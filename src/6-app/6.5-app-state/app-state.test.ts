// 6.5 app-state — tests (main.tsx wiring is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Meal } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { addMeal, createApp, DEFAULT_TARGETS, localDate, localTime, removeMeal, setWeight, validWeight } from './index';

const meal = (o: Partial<Meal> = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o });
const at = (iso: string) => () => new Date(iso);

describe('6.5 pure logic', () => {
  it('formats the local date, not the UTC date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDate(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });

  it('adds a meal, creating the day when missing, without mutating the input', () => {
    const days = [emptyDay('2026-01-04')];
    const { days: out, day } = addMeal(days, '2026-01-05', meal());
    expect(out.map((d) => d.date)).toEqual(['2026-01-04', '2026-01-05']);
    expect(day.meals).toHaveLength(1);
    expect(days).toHaveLength(1);
    expect(addMeal(out, '2026-01-05', meal({ name: 'egg' })).day.meals.map((m) => m.name)).toEqual(['oats', 'egg']);
  });
});

describe('6.5 weight and delete (pure)', () => {
  it('validates weight: finite, 50-700 lb, rounded to 1 decimal', () => {
    expect(validWeight(167.44)).toBe(167.4);
    expect(validWeight('180.5')).toBe(180.5);
    for (const bad of [49.9, 700.1, NaN, Infinity, '', 'abc', null, '0x64', '1e2', '1e400', '-170', '170.', ' ']) expect(validWeight(bad)).toBeNull();
    expect(validWeight(49.96)).toBe(50);      // rounds first, then checks the range
    expect(validWeight('700.04')).toBe(700);
    expect(validWeight(' 170 ')).toBe(170);
  });
  it('formats the local time as HH:MM', () => {
    expect(localTime(new Date(2026, 0, 5, 7, 5))).toBe('07:05');
  });
  it('sets weight on a day, creating it', () => {
    const { day } = setWeight([], '2026-01-05', 170, '07:05');
    expect(day.weight).toEqual({ lb: 170, at: '07:05' });
  });
  it('removes a meal only when it matches the expected name and time', () => {
    const days = addMeal(addMeal([], '2026-01-05', meal()).days, '2026-01-05', meal({ name: 'egg', at: '09:00' })).days;
    expect(removeMeal(days, '2026-01-05', 0, meal({ name: 'egg', at: '09:00' }))).toBeNull();
    expect(removeMeal(days, '2026-01-05', 5, meal())).toBeNull();
    expect(removeMeal(days, '2026-01-06', 0, meal())).toBeNull();
    expect(removeMeal(days, '2026-01-05', 1, meal({ name: 'egg', at: '09:00' }))!.day.meals.map((m) => m.name)).toEqual(['oats']);
  });
});

describe('6.5 createApp', () => {
  it('starts empty with default targets and no problems', () => {
    const s = createApp(localStore(memoryBackend()), at('2026-01-05T09:00:00')).snapshot();
    expect(s).toMatchObject({ days: [], targets: DEFAULT_TARGETS, today: '2026-01-05', problems: [], review: [], health: [], actions: [] });
  });

  it('logs a meal to today and persists it', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    app.logMeal(meal());
    app.logMeal(meal({ name: 'egg' }));
    expect(app.snapshot().days[0]!.meals).toHaveLength(2);
    const again = createApp(localStore(backend), at('2026-01-05T20:00:00')).snapshot();
    expect(again.days[0]).toMatchObject({ date: '2026-01-05' });
    expect(again.days[0]!.meals.map((m) => m.name)).toEqual(['oats', 'egg']);
  });

  it('reads today per snapshot so a long-open app rolls over at midnight', () => {
    let now = new Date('2026-01-05T23:59:00');
    const app = createApp(localStore(memoryBackend()), () => now);
    expect(app.snapshot().today).toBe('2026-01-05');
    now = new Date('2026-01-06T00:01:00');
    expect(app.snapshot().today).toBe('2026-01-06');
  });

  it('reports corrupt data and keeps a copy', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.days', '{not json');
    const app = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    expect(app.snapshot().problems.length).toBeGreaterThan(0);
    app.logMeal(meal());
    expect(backend.getItem('macro.v1.days.corrupt.0')).toBe('{not json');
  });

  it('two instances on one store both keep their meals (re-reads before saving)', () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    const b = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    a.logMeal(meal({ name: 'from a' }));
    b.logMeal(meal({ name: 'from b' }));
    const disk = createApp(localStore(backend), at('2026-01-05T10:00:00')).snapshot().days[0]!;
    expect(disk.meals.map((m) => m.name)).toEqual(['from a', 'from b']);
    expect(b.snapshot().days[0]!.meals).toHaveLength(2);
  });

  it('reload() picks up changes made elsewhere and the new date', () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    createApp(localStore(backend), at('2026-01-05T09:00:00')).logMeal(meal());
    expect(a.snapshot().days).toHaveLength(0);
    a.reload();
    expect(a.snapshot().days).toHaveLength(1);
  });

  it('keeps the good foods when some are bad, and reports each dropped one', () => {
    const backend = memoryBackend();
    const food = (key: string) => ({ key, per: 'g', source: 'label', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } });
    backend.setItem('macro.v1.foods', JSON.stringify({ foods: [food('oats'), food('oats'), food('milk')], composites: [] }));
    const s = createApp(localStore(backend), at('2026-01-05T09:00:00')).snapshot();
    expect([...s.table.foods.keys()].sort()).toEqual(['milk', 'oats']);
    expect(s.problems.filter((p) => p.startsWith('Food table: '))).toHaveLength(1);
    expect(s.targets).toEqual(DEFAULT_TARGETS);
  });

  it('logs weight to today, rejecting out-of-range values', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend), at('2026-01-05T07:30:00'));
    expect(app.logWeight(20)).toBe(false);
    expect(app.logWeight(171.26)).toBe(true);
    const day = createApp(localStore(backend), at('2026-01-05T08:00:00')).snapshot().days[0]!;
    expect(day.weight).toEqual({ lb: 171.3, at: '07:30' });
    expect(app.snapshot().days).toHaveLength(1);
  });

  it('deleteMeal re-reads the store: another instance\'s meal survives, a changed day is not touched', () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    const b = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    a.logMeal(meal({ name: 'one' }));
    b.logMeal(meal({ name: 'two', at: '09:00' }));
    expect(a.deleteMeal('2026-01-05', 1, meal({ name: 'two', at: '09:00' }))).toBe(true);   // a never saw 'two' itself
    expect(a.deleteMeal('2026-01-05', 0, meal({ name: 'wrong' }))).toBe(false);
    const disk = createApp(localStore(backend), at('2026-01-05T10:00:00')).snapshot().days[0]!;
    expect(disk.meals.map((m) => m.name)).toEqual(['one']);
  });
});
