// 2.1 exercise-library — tests: exact vs suggested matches, equipment and movement must agree
import { describe, expect, it } from 'vitest';
import { makeLibrary, resolveExercise, resolveWithVariant } from './index';

const lib = makeLibrary();
const r = (n: string, l = lib) => resolveWithVariant(l, n);
const nameOf = (n: string, l = lib) => { const x = r(n, l); return x && l.byId.get(x.id)!.name; };

describe('2.1 confidence tiers', () => {
  it('whole names, aliases and qualifier-stripped names are exact', () => {
    for (const n of ['Leg Press', 'bench', 'Leg Press (selector)', 'Pec Fly Machine, neutral grip', 'Treadmill, incline 5']) {
      expect(r(n)!.confidence).toBe('exact');
      expect(resolveExercise(lib, n)).toBe(r(n)!.id);
    }
  });

  it('matches that needed word folding, filler words or a partial name are only suggested, and resolveExercise ignores them', () => {
    for (const n of ['Leg Curl (seated)', 'Incline Press Dumbbell', 'Walking Lunges, dumbbells']) {
      expect(r(n)!.confidence).toBe('suggested');
      expect(resolveExercise(lib, n)).toBeNull();
    }
  });

  it('an equipment word does not block an otherwise exact match when the exercise uses that equipment', () => {
    expect(r('Barbell Romanian Deadlift')).toMatchObject({ confidence: 'exact', variant: 'barbell' });
    expect(nameOf('Barbell Romanian Deadlift')).toBe('Romanian Deadlift');
    expect(r('Romanian Deadlift')).toMatchObject({ confidence: 'exact', variant: '' });
    expect(r('Dumbbell Hammer Curl')).toMatchObject({ confidence: 'exact', variant: 'dumbbell' });
    expect(resolveExercise(lib, 'Cable Squat')).toBeNull();   // the squat is a barbell exercise
  });

  it('an equipment qualifier that disagrees with the exercise downgrades an exact match to a suggestion', () => {
    expect(r('Leg Press (dumbbell)')!.confidence).toBe('suggested');
    expect(r('Leg Press (selector)')!.confidence).toBe('exact');
  });
});

describe('2.1 equipment and movement must agree (invented examples of real mistakes)', () => {
  it('a standing cable curl is not a barbell curl', () => {
    const x = r('Standing Cable Curl')!;
    expect(lib.byId.get(x.id)!.equipment).toBe('cable');
    expect(x.confidence).toBe('suggested');
  });

  it('a seated dumbbell hammer curl is not a preacher hammer curl', () => {
    expect(nameOf('Seated Dumbbell Hammer Curl') ?? '').not.toMatch(/preacher/i);
    expect(nameOf('Seated Dumbbell Hammer Curl')).toBe('Hammer Curls');
  });

  it('a dual-pulley lat pulldown is not a one-arm pulldown', () => {
    expect(nameOf('Dual-Pulley Lat Pulldown')).not.toMatch(/one arm/i);
    expect(nameOf('Dual-Pulley Lat Pulldown')).toMatch(/pulldown/i);
  });

  it('a plate-loaded row machine is not seated cable rows', () => {
    expect(nameOf('Plate-Loaded Row Machine')).not.toBe('Seated Cable Rows');
    expect(lib.byId.get(r('Plate-Loaded Row Machine')!.id)!.equipment).toBe('machine');
  });

  it('a seated dumbbell overhead triceps extension is not the rope version', () => {
    const x = r('Seated Dumbbell Overhead Triceps Extension');
    expect(x === null ? '' : lib.byId.get(x.id)!.name).not.toMatch(/rope/i);
  });

  it('machine, selector and plate-loaded mean the same, so the same exercise is found however it is written', () => {
    const ids = ['Selector Chest Press Machine', 'Chest Press (selector)', 'Plate-Loaded Chest Press Machine', 'Chest Press Machine'].map((n) => r(n)!.id);
    expect(new Set(ids).size).toBe(1);
  });

  it('unilateral and movement words in the candidate need to be in the query', () => {
    expect(nameOf('Lat Pulldown')).not.toMatch(/one arm/i);
    expect(nameOf('Bench Press Zottman')).not.toMatch(/incline|decline/i);
  });
});

describe('2.1 personal aliases', () => {
  it('a confirmed alias becomes an exact match', () => {
    const id = r('Standing Cable Curl')!.id;
    const l = makeLibrary([], { 'standing cable curl (rope)': id });
    expect(r('Standing Cable Curl (rope)', l)).toMatchObject({ id, confidence: 'exact', variant: '' });
    expect(resolveExercise(l, 'standing cable curl (ROPE)')).toBe(id);
  });

  it('an alias for an unknown exercise, or one that is taken by another exercise, is skipped and reported', () => {
    const l = makeLibrary([], { 'my lift': 'nope', 'leg press': r('Treadmill')!.id });
    expect(l.errors).toHaveLength(2);
    expect(resolveExercise(l, 'my lift')).toBeNull();
    expect(nameOf('Leg Press', l)).toBe('Leg Press');
  });
});
