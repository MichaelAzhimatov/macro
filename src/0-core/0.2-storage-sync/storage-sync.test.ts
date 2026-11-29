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
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'v1' });
    s.saveDay({ ...emptyDay('2030-01-01'), notes: 'x' });
    const d = { ...emptyDay('2030-01-02'), notes: 'v2' };
    s.saveDay(d);
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-01', '2030-01-02']);
    expect(s.loadDays()[1]).toMatchObject({ date: '2030-01-02', notes: 'v2' });
    s.deleteDay('2030-01-01');                                        // the record stays (it carries the tombstones)
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-01', '2030-01-02']);
  });
  it('persists across store instances on one backend, under versioned keys', () => {
    const b = memoryBackend();
    localStore(b).saveDay({ ...emptyDay('2030-01-01'), notes: 'x' });
    expect(b.getItem('macro.v2.notes.2030-01-01')).not.toBeNull();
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
  it('preserve copies the stored blob aside once, and does nothing when nothing is stored', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.preserve('foods');
    expect(b.getItem('macro.v1.foods.corrupt.0')).toBeNull();
    b.setItem('macro.v1.foods', '{"foods":[],"composites":[]}');
    s.preserve('foods');
    s.preserve('foods');
    expect(b.getItem('macro.v1.foods.corrupt.0')).toBe('{"foods":[],"composites":[]}');
    expect(b.getItem('macro.v1.foods.corrupt.1')).toBeNull();
    b.setItem('macro.v1.foods', '[1]');
    s.preserve('foods');
    expect(b.getItem('macro.v1.foods.corrupt.1')).toBe('[1]');
  });
  it('keeps good days when one record is bad, and reports it', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', JSON.stringify([{ date: '2030-01-01', notes: 'kept' }, { date: 'bad' }]));
    const s = localStore(b);
    expect(s.loadDays()).toHaveLength(1);
    expect(s.problems()).toHaveLength(1);
  });
});

describe('localStore keeps the body measurement time', () => {
  it('round-trips bodyAt with the sites', () => {
    const s = localStore(memoryBackend());
    const d = { ...emptyDay('2030-01-01'), body: { waist: 32 }, bodyAt: '13:30' };
    s.saveDay(d);
    expect(s.loadDays()).toEqual([d]);
    expect(s.problems()).toEqual([]);
  });
});

describe('localStore foods and targets', () => {
  it('round-trips foods, composites and targets; null/empty when unset', () => {
    const s = localStore(memoryBackend());
    expect(s.loadFoods()).toMatchObject({ foods: [], composites: [] });
    expect(s.loadTargets()).toBeNull();
    const data = { foods: [food('rice')], composites: [{ key: 'lunch', expands: '100g rice' }] };
    s.saveFoods(data);
    s.saveTargets(targets);
    expect(s.loadFoods()).toMatchObject({ foods: [{ ...food('rice'), rev: 0 }], composites: data.composites });
    expect(s.loadTargets()).toEqual({ ...targets, rev: 0 });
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
    expect(s.loadFoods()).toMatchObject({ foods: [food('good')], composites: [] });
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
    expect(s.problems()).toContain('macro.v1.health: bad row');
    s.saveList('health', [{ id: 'a' }], validate);
    s.saveList('health', [{ id: 'a' }], validate);
    s.saveList('health', [{ id: 'a' }], validate);
    expect(b.getItem('macro.v1.health.corrupt.1')).toBeNull();
    expect(b.getItem('macro.v1.health.corrupt.0')).toBe(JSON.stringify([{ id: 'a' }, 5]));
    expect(s.problems()).toContain('macro.v1.health: bad row');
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
    ['macro.v2.notes.2030-01-01', (s) => s.saveDay({ ...emptyDay('2030-01-01'), notes: 'x' })],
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

describe('0.2 kept copies of damaged days', () => {
  it('kept("days") finds a day kept aside under its own key, and the blob ones too', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2026-11-28', '{broken day');
    b.setItem('macro.v1.days.corrupt.0', 'old blob');
    const s = localStore(b);
    expect(s.loadDays()).toEqual([]);
    s.saveDay({ ...emptyDay('2026-11-28'), notes: 'fresh' });   // saving over the unreadable day keeps a copy
    expect(b.getItem('macro.v1.day.2026-11-28.corrupt.0')).toBe('{broken day');
    expect(s.kept(['days'])).toEqual({ 'day.2026-11-28.corrupt.0': '{broken day', 'days.corrupt.0': 'old blob' });
  });
  it('only returns the kinds asked for', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2026-11-28.corrupt.0', 'x');
    b.setItem('macro.v1.foods.corrupt.0', 'y');
    expect(localStore(b).kept(['foods'])).toEqual({ 'foods.corrupt.0': 'y' });
    expect(localStore(b).kept(['targets'])).toEqual({});
  });
});

