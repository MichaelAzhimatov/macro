// 6.12 settings-data — tests for the pure parts (the screens are not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import { exportFileName, nameRows, previewFoods, previewLog } from './index';

const meal = (name: string) => ({ at: '08:00', name, cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 });
const day = (date: string, o: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...o });

describe('6.12 previewLog', () => {
  const file = [
    day('2026-01-04', { meals: [meal('a'), meal('b')], weight: { lb: 170, at: null } }),
    day('2026-01-05', { meals: [meal('c')], training: [{ at: null, exercise: 'Squat', sets: [[100, 5]] }], session: { name: 'A', start: null, end: null, minutes: null } }),
  ];

  it('counts what is in the file and what would really be new', () => {
    const existing = [day('2026-01-05', { meals: [meal('c')] })];
    expect(previewLog(existing, { days: file, errors: ['one warning'] })).toMatchObject({
      days: 2, meals: 3, workouts: 1, weighIns: 1, warnings: ['one warning'], added: 1, merged: 1, newMeals: 2, newWorkouts: 1, conflicts: [],
    });
  });

  it('shows nothing new when the same file is already stored', () => {
    expect(previewLog(file, { days: file, errors: [] })).toMatchObject({ added: 0, merged: 0, newMeals: 0, newWorkouts: 0 });
  });

  it('warns about weights outside 50-700 lb and does not count them', () => {
    const p = previewLog([], { days: [day('2026-11-27', { weight: { lb: 999, at: null } }), day('2026-11-28', { weight: { lb: 170, at: null } })], errors: [] });
    expect(p.warnings).toEqual(['2026-11-27: weight 999 not imported (outside 50–700 lb)']);
    expect(p.weighIns).toBe(1);
  });

  it('lists values it would keep instead of the file\'s', () => {
    const mine = [day('2026-01-04', { weight: { lb: 168, at: null } })];
    expect(previewLog(mine, { days: file, errors: [] }).conflicts).toEqual(['2026-01-04: kept your weight 168 (file had 170)']);
  });
});

describe('6.12 previewFoods', () => {
  it('counts foods and composites and passes warnings on', () => {
    expect(previewFoods({ foods: [{ key: 'a', per: 'g', source: 'label', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } }], composites: [], errors: ['w'] }))
      .toEqual({ foods: 1, composites: 0, warnings: ['w'] });
  });
});

describe('6.12 nameRows', () => {
  const lib = makeLibrary();
  const logged = (exercise: string) => day('2026-01-05', { training: [{ at: null, exercise, sets: [[1, 1]] }] });
  it('lists only names the library cannot place exactly, each once, with a suggestion when there is one', () => {
    const rows = nameRows([logged('Squat'), logged('Zzzzz Unknown Lift'), logged('zzzzz unknown lift')], lib);
    expect(rows.map((r) => r.name)).toEqual(['Zzzzz Unknown Lift']);
    expect(rows[0]!.suggestion).toBeUndefined();
  });
  it('shows what a name is suggested to be', () => {
    const r = nameRows([logged('Leg Curl (seated)')], lib);
    expect(r).toHaveLength(1);
    expect(r[0]!.suggestion).toMatchObject({ name: 'Seated Leg Curl' });
  });
  it('is empty when every name resolves', () => {
    expect(nameRows([logged('Squat')], lib)).toEqual([]);
  });
});

describe('6.12 exportFileName', () => {
  it('names the download by date', () => expect(exportFileName('2026-01-05')).toBe('macro-export-2026-01-05.json'));
});
