// 2.1 exercise-library — tests: the bundled list, deterministic search, name-to-id lookup, custom exercises
import { describe, expect, it } from 'vitest';
import { BUNDLED, makeLibrary, norm, resolveExercise, searchExercises, type ExerciseInfo } from './index';

const lib = makeLibrary();
const names = (q: string, limit?: number) => searchExercises(lib, q, limit).map((e) => e.name);
const custom = (id: string, name: string, o: Partial<ExerciseInfo> = {}): ExerciseInfo =>
  ({ id, name, primary: ['chest'], secondary: [], equipment: 'cable', kind: 'weight', ...o });

describe('2.1 bundled list', () => {
  const MUSCLES = new Set(['abdominals', 'abductors', 'adductors', 'biceps', 'calves', 'chest', 'forearms', 'glutes', 'hamstrings',
    'lats', 'lower back', 'middle back', 'neck', 'quadriceps', 'shoulders', 'traps', 'triceps']);
  const KINDS = new Set(['weight', 'bodyweight', 'assisted', 'timed']);

  it('has the slimmed public-domain set with complete, valid rows', () => {
    expect(BUNDLED.length).toBeGreaterThan(600);
    for (const e of BUNDLED) {
      expect(e.id && e.name).toBeTruthy();
      expect(KINDS.has(e.kind)).toBe(true);
      expect(e.primary.length).toBeGreaterThan(0);
      for (const m of [...e.primary, ...e.secondary]) expect(MUSCLES.has(m)).toBe(true);
      expect(e.equipment).toBeTruthy();
    }
  });

  it('loads with no errors: unique ids, and no name or alias claimed twice', () => {
    expect(lib.errors).toEqual([]);
    expect(lib.byId.size).toBe(BUNDLED.length);
  });

  it('assigns kinds sensibly', () => {
    const kind = (name: string) => BUNDLED.find((e) => e.name === name)?.kind;
    expect(kind('Plank')).toBe('timed');
    expect(kind('Pushups')).toBe('bodyweight');
    expect(kind('Band Assisted Pull-Up')).toBe('assisted');
    expect(kind('Barbell Squat')).toBe('weight');
  });
});

describe('2.1 search', () => {
  it('finds the common lift first by plain name or alias', () => {
    expect(names('bench press')[0]).toBe('Barbell Bench Press - Medium Grip');
    expect(names('squat')[0]).toBe('Barbell Squat');
    expect(names('deadlift')[0]).toBe('Barbell Deadlift');
    expect(names('ohp')[0]).toBe('Barbell Shoulder Press');
    expect(names('rdl')[0]).toBe('Romanian Deadlift');
  });

  it('ignores case, punctuation, hyphens and plurals', () => {
    for (const q of ['pullup', 'Pull-Ups', 'pull UP', 'PULLUPS']) expect(names(q)[0]).toBe('Pullups');
    expect(names('push ups')[0]).toBe('Pushups');
  });

  it('matches words anywhere in the name, and muscles', () => {
    expect(names('incline dumbbell')).toContain('Incline Dumbbell Press');
    expect(names('lats').length).toBeGreaterThan(5);
    expect(searchExercises(lib, 'lats').every((e) => [...e.primary, ...e.secondary].includes('lats') || /lat/i.test(e.name))).toBe(true);
  });

  it('returns nothing for an empty or unmatched query, and honours the limit', () => {
    expect(names('')).toEqual([]);
    expect(names('   ')).toEqual([]);
    expect(names('zzzzqq')).toEqual([]);
    expect(names('curl', 5)).toHaveLength(5);
    expect(names('curl').length).toBeLessThanOrEqual(20);
  });

  it('is deterministic: the same query gives the same order', () => {
    expect(names('press')).toEqual(names('press'));
    expect(searchExercises(makeLibrary(), 'row').map((e) => e.name)).toEqual(names('row'));
  });
});

describe('2.1 resolveExercise', () => {
  it('maps a logged name, alias or id to one id', () => {
    const id = lib.byId.get(lib.names.get(norm('Barbell Bench Press - Medium Grip'))!)!.id;
    for (const n of ['bench', 'Bench Press', 'barbell bench press - medium grip', id]) expect(resolveExercise(lib, n)).toBe(id);
    expect(resolveExercise(lib, 'not a lift')).toBeNull();
  });
});

describe('2.1 custom exercises', () => {
  it('merges extra exercises and finds them', () => {
    const l = makeLibrary([custom('x:cable-fly', 'Cable Fly Special', { aliases: ['cfs'] })]);
    expect(l.errors).toEqual([]);
    expect(resolveExercise(l, 'cfs')).toBe('x:cable-fly');
    expect(searchExercises(l, 'special')[0]!.id).toBe('x:cable-fly');
  });

  it('skips an extra that clashes by id, name or alias, and says why', () => {
    const l = makeLibrary([
      custom('x:a', 'Pullups'), custom('x:b', 'Fresh Move', { aliases: ['bench'] }), custom(BUNDLED[0]!.id, 'Other'), custom('x:ok', 'Fine Move'),
    ]);
    expect(l.errors).toHaveLength(3);
    expect(l.all.some((e) => e.id === 'x:ok')).toBe(true);
    expect(l.all.some((e) => e.id === 'x:a' || e.id === 'x:b')).toBe(false);
  });
});
