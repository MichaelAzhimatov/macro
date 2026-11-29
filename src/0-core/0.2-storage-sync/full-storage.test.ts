// 0.2 storage-sync — tests for a full phone and for acknowledgements that must match the whole damaged text
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day } from '../0.1-data-model';

const meal = (id: string) => ({ id, rev: 0, at: '08:00', name: id, ...ZERO, cal: 1, q: 100 });
const day = (date: string, ids: string[] = []): Day => ({ ...emptyDay(date), meals: ids.map(meal) });

/** A backend that refuses writes once the stored text would pass `limit` characters. */
function quota(b: ReturnType<typeof memoryBackend>, limit: { chars: number }) {
  const size = () => b.keys!().reduce((n, k) => n + k.length + (b.getItem(k)?.length ?? 0), 0);
  return {
    ...b,
    setItem(k: string, v: string) {
      if (size() - (b.getItem(k)?.length ?? 0) - (b.getItem(k) === null ? 0 : k.length) + k.length + v.length > limit.chars) throw Object.assign(new Error('storage full'), { name: 'QuotaExceededError' });
      b.setItem(k, v);
    },
    used: size,
  };
}

describe('migration when storage is full', () => {
  it('does not crash, shows every day anyway, says how much is not moved, and finishes on a later start', () => {
    const raw = memoryBackend();
    raw.setItem('macro.v1.days', JSON.stringify([day('2030-01-01', ['a']), day('2030-01-02', ['b']), day('2030-01-03', ['c'])]));
    const limit = { chars: Infinity };
    const b = quota(raw, limit);
    limit.chars = b.used() + 'macro.v2.meals.2030-01-01'.length + 260;     // room for about one table-day of rows
    const s = localStore(b);
    expect(() => s.loadDays()).not.toThrow();
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-01', '2030-01-02', '2030-01-03']);   // the rest are read from memory
    expect(s.problems().join()).toMatch(/storage full — [12] table-days? not moved yet; free space/);
    expect(s.damaged()).toEqual(['days']);
    expect(raw.getItem('macro.v2.migrated')).toBeNull();
    limit.chars = Infinity;                                          // space was freed
    const next = localStore(b);
    expect(next.loadDays()).toHaveLength(3);
    expect(next.problems().join()).not.toContain('storage full');
    expect(raw.getItem('macro.v2.migrated')).not.toBeNull();
    expect(raw.keys!().filter((k) => /^macro\.v2\.meals\.\d/.test(k))).toHaveLength(3);
  });
  it('a day saved while some are still waiting does not hide the waiting ones', () => {
    const raw = memoryBackend();
    raw.setItem('macro.v1.days', JSON.stringify([day('2030-01-01', ['a']), day('2030-01-02', ['b'])]));
    const limit = { chars: 0 };
    const b = quota(raw, limit);
    limit.chars = b.used();                                          // nothing more fits
    const s = localStore(b);
    expect(s.loadDays()).toHaveLength(2);
    limit.chars = Infinity;
    s.saveDay(day('2030-01-03', ['c']));
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-01', '2030-01-02', '2030-01-03']);
  });
});

describe('migrating a day that was waiting to sync, on a full phone', () => {
  it('keeps the old day mark until the row marks are written, in one step', () => {
    const raw = memoryBackend();
    raw.setItem('macro.v1.day.2030-01-01', JSON.stringify(day('2030-01-01', ['a'])));
    raw.setItem('macro.v1.dirty', JSON.stringify({ n: 1, init: true, dirty: { 'day:2030-01-01': 1 }, seen: {} }));
    let journalFull = true;                                           // the rows fit; the journal write is the one that fails
    const b = { ...raw, setItem: (k: string, v: string) => { if (k === 'macro.v1.dirty' && journalFull) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); raw.setItem(k, v); } };
    const s = localStore(b);
    expect(() => s.loadDays()).not.toThrow();
    expect(s.loadDays()).toHaveLength(1);
    expect(JSON.parse(raw.getItem('macro.v1.dirty')!).dirty).toEqual({ 'day:2030-01-01': 1 });   // not half converted
    expect(raw.getItem('macro.v2.migrated')).toBeNull();
    expect(s.problems().join()).toContain('not moved yet');
    journalFull = false;
    const next = localStore(b);
    next.loadDays();
    expect(Object.keys(next.dirty())).toEqual(['meals:a@2030-01-01']);
    expect(JSON.parse(raw.getItem('macro.v1.dirty')!).dirty['day:2030-01-01']).toBeUndefined();
    expect(raw.getItem('macro.v2.migrated')).not.toBeNull();
  });
});

describe('a repaired blob forgets its acknowledgement', () => {
  it('the same tear again, after the blob was repaired, is new damage', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    const torn = (b.getItem('macro.v2.meals.2030-01-01') ?? '').slice(0, 15);
    b.setItem('macro.v2.meals.2030-01-01', torn);
    s.loadDays();
    s.acknowledgeProblems();
    s.loadDays();
    expect(s.damaged()).toEqual([]);
    s.saveDay(day('2030-01-01', ['b']));                            // repaired
    b.setItem('macro.v2.meals.2030-01-01', torn);                    // the very same text again
    s.loadDays();
    expect(s.damaged()).toEqual(['days']);
  });
});

describe('an acknowledgement is tied to the whole damaged text', () => {
  it('different damaged text that happens to hash the same is still new damage', async () => {
    const { hash } = await import('../0.3-import-export');
    const seen = new Map<string, string>();
    let a = '', b = '';
    for (let i = 0; !b; i++) {
      const t = `{"torn${i}`, h = hash(t);
      if (seen.has(h)) { a = seen.get(h)!; b = t; } else seen.set(h, t);
    }
    expect(hash(a)).toBe(hash(b));
    const bk = memoryBackend();
    const s = localStore(bk);
    bk.setItem('macro.v1.targets', a);
    s.loadTargets();
    s.acknowledgeProblems();
    s.loadTargets();
    expect(s.damaged()).toEqual([]);
    bk.setItem('macro.v1.targets', b);
    s.loadTargets();
    expect(s.damaged()).toEqual(['targets']);
  });
});

describe('a save on a nearly full phone is never saved but unsynced', () => {
  it('the journal mark comes first: either both the day and its mark exist, or neither', () => {
    for (let room = 0; room <= 700; room += 4) {
      const raw = memoryBackend();
      const limit = { chars: Infinity };
      const b = quota(raw, limit);
      const s = localStore(b);
      s.saveDay(day('2030-01-01', ['a']));
      for (const [k, stamp] of Object.entries(s.dirty())) s.clean(k, stamp);
      limit.chars = b.used() + room;
      let threw = false;
      try { s.saveDay(day('2030-01-02', ['b'])); } catch { threw = true; }
      const saved = s.loadDays().some((d) => d.date === '2030-01-02');
      const marked = 'meals:b@2030-01-02' in s.dirty();
      if (saved) expect(marked, `room ${room}: saved but never marked`).toBe(true);
      if (!threw) expect(saved && marked).toBe(true);
    }
  });
  it('a mark with no day behind it is cleaned by the next push, not sent', async () => {
    const { syncClient } = await import('../0.5-sync-client');
    const raw = memoryBackend();
    const store = localStore(raw);
    store.mark('meals:ghost@2030-01-02');                           // marked, but the write that should follow it failed
    const calls: string[] = [];
    const fetch = (async (url: string, init: RequestInit = {}) => { calls.push(`${init.method ?? 'GET'} ${url}`); return new Response('{}', { status: 404 }); }) as unknown as typeof globalThis.fetch;
    await syncClient({ baseUrl: 'https://x.test', token: 't', store, fetch, now: () => new Date('2030-01-03T00:00:00Z') }).push();
    expect(store.dirty()).toEqual({});
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
  });
});
