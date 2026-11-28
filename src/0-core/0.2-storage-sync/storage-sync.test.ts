// 0.2 storage-sync — tests with invented data
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Food, Targets } from '../0.1-data-model';

const food = (key: string, over: object = {}): Food =>
  ({ key, per: 'g', macros: { ...ZERO, cal: 1 }, source: 'label', ...over }) as Food;
const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 60, sugarMax: 40, fiberMin: 30 };

describe('localStore days', () => {
  it('starts empty, inserts, replaces by date, sorts, deletes', () => {
    const s = localStore(memoryBackend());
    expect(s.loadDays()).toEqual([]);
    s.saveDay(emptyDay('2030-01-02'));
    s.saveDay(emptyDay('2030-01-01'));
    const d = { ...emptyDay('2030-01-02'), notes: 'v2' };
    s.saveDay(d);
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-01', '2030-01-02']);
    expect(s.loadDays()[1]).toEqual(d);
    s.deleteDay('2030-01-01');
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-02']);
  });
  it('persists across store instances on one backend, under versioned keys', () => {
    const b = memoryBackend();
    localStore(b).saveDay(emptyDay('2030-01-01'));
    expect(b.getItem('macro.v1.days')).not.toBeNull();
    expect(localStore(b).loadDays()).toHaveLength(1);
  });
  it('reports a corrupt blob, survives, and keeps a copy instead of overwriting', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', '{broken');
    const s = localStore(b);
    expect(s.loadDays()).toEqual([]);
    expect(s.problems()[0]).toContain('days');
    s.saveDay(emptyDay('2030-01-01'));
    expect(b.getItem('macro.v1.days.corrupt.0')).toBe('{broken');
  });
  it('keeps good days when one record is bad, and reports it', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', JSON.stringify([{ date: '2030-01-01' }, { date: 'bad' }]));
    const s = localStore(b);
    expect(s.loadDays()).toHaveLength(1);
    expect(s.problems()).toHaveLength(1);
  });
});

describe('localStore foods and targets', () => {
  it('round-trips foods, composites and targets; null/empty when unset', () => {
    const s = localStore(memoryBackend());
    expect(s.loadFoods()).toEqual({ foods: [], composites: [] });
    expect(s.loadTargets()).toBeNull();
    const data = { foods: [food('rice')], composites: [{ key: 'lunch', expands: '100g rice' }] };
    s.saveFoods(data);
    s.saveTargets(targets);
    expect(s.loadFoods()).toEqual(data);
    expect(s.loadTargets()).toEqual(targets);
  });
  it('skips and reports bad foods', () => {
    const b = memoryBackend();
    const bad = [
      food('a', { per: 'oz' }),
      food('b', { macros: { ...ZERO, cal: -1 } }),
      food('c', { macros: { ...ZERO, fat: null } }),
      { per: 'g', macros: ZERO },
      food('good'),
    ];
    b.setItem('macro.v1.foods', JSON.stringify({ foods: bad, composites: [{ key: 1 }] }));
    const s = localStore(b);
    expect(s.loadFoods()).toEqual({ foods: [food('good')], composites: [] });
    expect(s.problems()).toHaveLength(5);
  });
  it('reports corrupt targets and returns null', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.targets', JSON.stringify({ cal: 'x' }));
    const s = localStore(b);
    expect(s.loadTargets()).toBeNull();
    expect(s.problems()).toHaveLength(1);
  });
});

describe('generic lists', () => {
  const validate = (raw: unknown) => {
    const rows = Array.isArray(raw) ? raw : [];
    const items = rows.filter((r): r is { id: string } => typeof r?.id === 'string');
    return { items, errors: rows.length === items.length ? [] : ['bad row'] };
  };
  it('round-trips under a versioned key; empty when unset', () => {
    const b = memoryBackend();
    const s = localStore(b);
    expect(s.loadList('review', validate)).toEqual([]);
    s.saveList('review', [{ id: 'a' }], validate);
    expect(b.getItem('macro.v1.review')).not.toBeNull();
    expect(localStore(b).loadList('review', validate)).toEqual([{ id: 'a' }]);
    expect(s.loadList('health', validate)).toEqual([]);
  });
  it('reports bad rows and keeps a copy of the blob before overwriting', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.health', JSON.stringify([{ id: 'a' }, 5]));
    const s = localStore(b);
    expect(s.loadList('health', validate)).toEqual([{ id: 'a' }]);
    expect(s.problems()).toEqual(['macro.v1.health: bad row']);
    s.saveList('health', [{ id: 'a' }], validate);
    s.saveList('health', [{ id: 'a' }], validate);
    s.saveList('health', [{ id: 'a' }], validate);
    expect(b.getItem('macro.v1.health.corrupt.1')).toBeNull();
    expect(b.getItem('macro.v1.health.corrupt.0')).toBe(JSON.stringify([{ id: 'a' }, 5]));
    expect(s.problems()).toEqual(['macro.v1.health: bad row']);
  });
  it('fresh store: a blob with bad rows is preserved before overwrite', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.health', JSON.stringify([{ id: 'a' }, 5]));
    localStore(b).saveList('health', [], validate);
    expect(b.getItem('macro.v1.health.corrupt.0')).toBe(JSON.stringify([{ id: 'a' }, 5]));
  });
  it('reports unparseable JSON', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.actions', '{oops');
    const s = localStore(b);
    expect(s.loadList('actions', validate)).toEqual([]);
    expect(s.problems()).toHaveLength(1);
  });
});

describe('preserving unreadable blobs on a fresh store (no load first)', () => {
  const cases: [string, (s: ReturnType<typeof localStore>) => void][] = [
    ['macro.v1.days', (s) => s.saveDay(emptyDay('2030-01-01'))],
    ['macro.v1.foods', (s) => s.saveFoods({ foods: [], composites: [] })],
    ['macro.v1.targets', (s) => s.saveTargets(targets)],
    ['macro.v1.review', (s) => s.saveList('review', [], () => ({ items: [], errors: [] }))],
  ];
  it.each(cases)('%s keeps a copy of garbage, and each later corruption too', (key, save) => {
    const b = memoryBackend();
    b.setItem(key, '{broken');
    save(localStore(b));
    expect(b.getItem(`${key}.corrupt.0`)).toBe('{broken');
    expect(b.getItem(key)).not.toBe('{broken');
    b.setItem(key, '{broken again');
    save(localStore(b));
    expect(b.getItem(`${key}.corrupt.0`)).toBe('{broken');
    expect(b.getItem(`${key}.corrupt.1`)).toBe('{broken again');
  });
  it('does not make copies of clean data', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(emptyDay('2030-01-01'));
    s.saveDay(emptyDay('2030-01-02'));
    s.saveTargets(targets);
    s.saveTargets(targets);
    expect(b.getItem('macro.v1.days.corrupt.0')).toBeNull();
    expect(b.getItem('macro.v1.targets.corrupt.0')).toBeNull();
  });
});

describe('dirty journal (for sync)', () => {
  const clock = () => { let n = 0; return () => `2030-01-01T00:00:0${n++}.000Z`; };
  it('marks every save and delete with the time of change, and persists', () => {
    const b = memoryBackend();
    const s = localStore(b, clock());
    s.saveDay(emptyDay('2030-01-02'));
    s.saveFoods({ foods: [], composites: [] });
    s.saveTargets(targets);
    s.saveList('review', [], () => ({ items: [], errors: [] }));
    s.deleteDay('2030-01-03');
    expect(localStore(b).dirty()).toEqual({
      'day:2030-01-02': '2030-01-01T00:00:00.000Z', foods: '2030-01-01T00:00:01.000Z', targets: '2030-01-01T00:00:02.000Z',
      'list:review': '2030-01-01T00:00:03.000Z', 'day:2030-01-03': '2030-01-01T00:00:04.000Z',
    });
  });
  it('a later change moves the stamp; clean removes only a matching stamp', () => {
    const s = localStore(memoryBackend(), clock());
    s.saveDay(emptyDay('2030-01-02'));            // :00
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'x' }); // :01
    s.clean('day:2030-01-02', '2030-01-01T00:00:00.000Z');
    expect(Object.keys(s.dirty())).toEqual(['day:2030-01-02']);
    s.clean('day:2030-01-02', '2030-01-01T00:00:01.000Z');
    expect(s.dirty()).toEqual({});
  });
  it('quietly writes without marking, and restores marking after, even on a throw', () => {
    const s = localStore(memoryBackend(), clock());
    s.quietly(() => s.saveDay(emptyDay('2030-01-02')));
    expect(s.dirty()).toEqual({});
    expect(() => s.quietly(() => { throw new Error('x'); })).toThrow();
    s.saveDay(emptyDay('2030-01-03'));
    expect(Object.keys(s.dirty())).toEqual(['day:2030-01-03']);
  });
  it('an unreadable journal reads as empty and is reported', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.dirty', '{oops');
    const s = localStore(b);
    expect(s.dirty()).toEqual({});
    expect(s.problems()).toHaveLength(1);
  });
});
