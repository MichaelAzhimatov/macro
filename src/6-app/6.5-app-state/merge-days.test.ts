// 6.5 app-state — tests: merging imported days into the days already stored
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Exercise, type Meal } from '../../0-core/0.1-data-model/index';
import { mergeDays } from './index';

const meal = (o: Partial<Meal> & { id?: string } = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o } as Meal);
const day = (date: string, o: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...o });
const lift = (o: Partial<Exercise> = {}): Exercise => ({ at: '18:00', exercise: 'Squat', sets: [[100, 5]], ...o });

describe('6.5 mergeDays', () => {
  it('adds days that are not there and keeps the others untouched', () => {
    const mine = day('2026-01-05', { meals: [meal()] });
    const r = mergeDays([mine], [day('2026-01-04', { meals: [meal({ name: 'egg' })] })]);
    expect(r.days.map((d) => d.date)).toEqual(['2026-01-04', '2026-01-05']);
    expect(r).toMatchObject({ added: 1, merged: 0, newMeals: 1 });
    expect(r.changed.map((d) => d.date)).toEqual(['2026-01-04']);
  });

  it('a day in both keeps its meals and gains the imported ones, without duplicating', () => {
    const mine = day('2026-01-05', { meals: [meal()] });
    const incoming = day('2026-01-05', { meals: [meal(), meal({ name: 'egg', at: '09:00' })] });
    const r = mergeDays([mine], [incoming]);
    expect(r.days[0]!.meals.map((m) => m.name)).toEqual(['oats', 'egg']);
    expect(r).toMatchObject({ added: 0, merged: 1, newMeals: 1 });
  });

  it('importing the same file again changes nothing', () => {
    const file = [day('2026-01-05', { meals: [meal(), meal()], training: [lift()], weight: { lb: 170, at: null } })];
    const once = mergeDays([], file);
    const twice = mergeDays(once.days, file);
    expect(twice.days).toEqual(once.days);
    expect(twice).toMatchObject({ changed: [], newMeals: 0, newWorkouts: 0 });
    expect(once.days[0]!.meals).toHaveLength(2);   // two identical meals in one file stay two
  });

  it('dedupes by id when both sides have one, so identical meals with different ids stay two', () => {
    const a = day('2026-01-05', { meals: [meal({ id: 'e-1' })] });
    const r = mergeDays([a], [day('2026-01-05', { meals: [meal({ id: 'e-1' }), meal({ id: 'e-2' })] })]);
    expect(r.days[0]!.meals).toHaveLength(2);
    // a real id that matches nothing is another meal, as syncing would also say
    expect(mergeDays([a], [day('2026-01-05', { meals: [meal({ id: 'e-other' })] })]).days[0]!.meals).toHaveLength(2);
  });

  it('keeps your value for weight, session and notes, and lists the conflicts', () => {
    const mine = day('2026-01-05', { weight: { lb: 170, at: '07:00' }, notes: 'mine', session: { name: 'A', start: null, end: null, minutes: null } });
    const theirs = day('2026-01-05', { weight: { lb: 172, at: '08:00' }, notes: 'theirs', session: { name: 'B', start: null, end: null, minutes: null } });
    const r = mergeDays([mine], [theirs]);
    expect(r.days[0]).toMatchObject({ weight: { lb: 170, at: '07:00' }, notes: 'mine', session: { name: 'A' } });
    expect(r.conflicts).toEqual(['2026-01-05: kept your weight 170 (file had 172)', '2026-01-05: kept your session "A" (file had "B")', '2026-01-05: kept your notes']);
  });

  it('fills what is empty from the file', () => {
    const r = mergeDays([day('2026-01-05')], [day('2026-01-05', { weight: { lb: 172, at: null }, notes: 'n', body: { waist: 32 }, training: [lift()] })]);
    expect(r.days[0]).toMatchObject({ weight: { lb: 172 }, notes: 'n', body: { waist: 32 } });
    expect(r).toMatchObject({ newWorkouts: 1, conflicts: [] });
  });

  it('merges repeated dates inside the file too', () => {
    const r = mergeDays([], [day('2026-01-05', { meals: [meal({ name: 'a' })] }), day('2026-01-05', { meals: [meal({ name: 'b' })] })]);
    expect(r.days).toHaveLength(1);
    expect(r.days[0]!.meals.map((m) => m.name)).toEqual(['a', 'b']);
  });

  it('a time only counts when both meals have one', () => {
    const r = mergeDays([day('2026-01-05', { meals: [meal({ name: 'egg', at: '08:00' })] })], [day('2026-01-05', { meals: [meal({ name: 'egg', at: null })] })]);
    expect(r.days[0]!.meals).toHaveLength(1);
    expect(mergeDays([day('2026-01-05', { meals: [meal({ name: 'egg', at: '08:00' })] })], [day('2026-01-05', { meals: [meal({ name: 'egg', at: '09:00' })] })]).days[0]!.meals).toHaveLength(2);
    const l = mergeDays([day('2026-01-05', { training: [lift({ at: null })] })], [day('2026-01-05', { training: [lift({ at: '18:00' })] })]);
    expect(l.days[0]!.training).toHaveLength(1);
  });

  it('counts duplicates: 1 egg stored and 2 identical eggs in the file gives 2 eggs', () => {
    const egg = meal({ name: 'egg' });
    const r = mergeDays([day('2026-01-05', { meals: [egg] })], [day('2026-01-05', { meals: [egg, egg] })]);
    expect(r.days[0]!.meals).toHaveLength(2);
    expect(r.newMeals).toBe(1);
    expect(mergeDays(r.days, [day('2026-01-05', { meals: [egg, egg] })]).newMeals).toBe(0);   // and again changes nothing
    expect(mergeDays([], [day('2026-01-05', { meals: [egg, egg] })]).days[0]!.meals).toHaveLength(2);   // same as a new date
  });

  it('merges body measurements per key: yours stays, missing ones come from the file, differences are listed', () => {
    const r = mergeDays([day('2026-01-05', { body: { waist: 32 } })], [day('2026-01-05', { body: { waist: 33, chest: 40 } })]);
    expect(r.days[0]!.body).toEqual({ waist: 32, chest: 40 });
    expect(r.conflicts).toEqual(['2026-01-05: kept your waist 32 (file had 33)']);
    expect(r.changed).toHaveLength(1);
  });

  it('a file without ids (it gets made-up ids) does not double a meal the app logged', () => {
    const logged = day('2026-01-05', { meals: [meal({ id: 'app-1700000000000' })] });
    const fromFile = day('2026-01-05', { meals: [meal({ id: 'mxyz123' })] });         // same meal, an id made from its position
    const r = mergeDays([logged], [fromFile]);
    expect(r.days[0]!.meals).toHaveLength(1);
    expect(r).toMatchObject({ newMeals: 0, changed: [] });
  });
  it('the app\'s own export imported again adds nothing, and ids still win when they match', () => {
    const mine = day('2026-01-05', { meals: [meal({ id: 'a-1' }), meal({ id: 'b-1' })] });
    expect(mergeDays([mine], [structuredClone(mine)])).toMatchObject({ newMeals: 0, changed: [] });
  });
  it('two identical meals in a file count as two against one stored', () => {
    const r = mergeDays([day('2026-01-05', { meals: [meal({ id: 'app-1' })] })], [day('2026-01-05', { meals: [meal({ id: 'mh1' }), meal({ id: 'mh2' })] })]);
    expect(r.days[0]!.meals).toHaveLength(2);
    expect(r.newMeals).toBe(1);
  });

  it('another phone\'s export (real ids) adds what this phone lacks: 2 eggs into 1 egg gives 3, like syncing', () => {
    const egg = (id: string) => meal({ id, name: 'egg', cal: 70 });
    const phoneC = day('2026-01-05', { meals: [egg('0mx1-c1')] });
    const phoneB = day('2026-01-05', { meals: [egg('0mx1-b1'), egg('0mx1-b2')] });
    const r = mergeDays([phoneC], [phoneB]);
    expect(r.days[0]!.meals).toHaveLength(3);
    expect(r.newMeals).toBe(2);
  });
  it('only made-up ids fall back to content: a made-up id matches an unmatched stored meal, a real one never does', () => {
    const stored = day('2026-01-05', { meals: [meal({ id: 'app-1' })] });
    expect(mergeDays([stored], [day('2026-01-05', { meals: [meal({ id: 'xabc12' })] })]).newMeals).toBe(0);    // made up (an exercise-style hash id also counts)
    expect(mergeDays([stored], [day('2026-01-05', { meals: [meal({ id: 'app-2' })] })]).newMeals).toBe(1);
  });
});
