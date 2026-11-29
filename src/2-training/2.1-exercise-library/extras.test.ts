// 2.1 exercise-library — tests: favourites rank first in search; step-by-step instructions load on demand
import { describe, expect, it } from 'vitest';
import { instructionsFor, makeInstructions, makeLibrary, searchExercises } from './index';

const lib = makeLibrary();

describe('favourites', () => {
  it('rank first among the matches, the rest keep their order', () => {
    const plain = searchExercises(lib, 'curl').map((e) => e.id);
    const fav = plain[4]!;
    const ranked = searchExercises(lib, 'curl', 20, new Set([fav])).map((e) => e.id);
    expect(ranked[0]).toBe(fav);
    expect(ranked.slice(1)).toEqual(plain.filter((id) => id !== fav).slice(0, 19));
  });
  it('a favourite that does not match the query is not added', () => {
    expect(searchExercises(lib, 'curl', 20, new Set(['Barbell_Squat'])).map((e) => e.id)).not.toContain('Barbell_Squat');
  });
});

describe('instructions', () => {
  it('gives the steps for a staple, without the "repeat for the recommended reps" filler', async () => {
    const steps = await instructionsFor('Barbell_Squat');
    expect(steps.length).toBeGreaterThanOrEqual(4);
    expect(steps.join(' ')).toMatch(/squat rack/);
    expect(steps.some((s) => /recommended amount of repetitions/i.test(s))).toBe(false);
  });
  it('gives none for an unknown id', async () => {
    expect(await instructionsFor('made-up-exercise')).toEqual([]);
  });
  it('forgets a failed load (offline) and tries again next time', async () => {
    let calls = 0;
    const get = makeInstructions(async () => { calls++; if (calls === 1) throw new Error('offline'); return { a: ['step one'] }; });
    await expect(get('a')).rejects.toThrow('offline');
    expect(await get('a')).toEqual(['step one']);
    expect(await get('a')).toEqual(['step one']);
    expect(calls).toBe(2);
  });
});
