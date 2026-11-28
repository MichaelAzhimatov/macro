// 1.5 closer — scores an end-of-day total against targets and words what it misses
import type { Macros, Targets } from '../../0-core/0.1-data-model';

/** Lower is better. */
export function score(e: Macros, t: Targets, parts: number): number {
  return 3 * Math.abs(e.cal - t.cal) / t.cal
    + 3 * Math.max(0, t.protein - e.protein) / t.protein
    + Math.abs(e.carb - t.carb) / t.carb
    + 1.5 * Math.max(0, e.fat - t.fat) / t.fat
    + Math.max(0, e.sugar - t.sugarMax) / t.sugarMax
    + Math.max(0, t.fiberMin - e.fiber) / t.fiberMin
    + 0.04 * parts;
}

/** Plain-words list of targets the total misses, e.g. "protein 12 short", "fat +6". */
export function misses(e: Macros, t: Targets): string[] {
  const out: string[] = [];
  const r = Math.round;
  if (Math.abs(e.cal - t.cal) > 0.05 * t.cal) out.push(`cal ${e.cal > t.cal ? '+' : '-'}${r(Math.abs(e.cal - t.cal))}`);
  if (t.protein - e.protein >= 1) out.push(`protein ${r(t.protein - e.protein)} short`);
  if (Math.abs(e.carb - t.carb) > 0.1 * t.carb) out.push(`carb ${e.carb > t.carb ? '+' : '-'}${r(Math.abs(e.carb - t.carb))}`);
  if (e.fat - t.fat >= 1) out.push(`fat +${r(e.fat - t.fat)}`);
  if (e.sugar - t.sugarMax >= 1) out.push(`sugar +${r(e.sugar - t.sugarMax)}`);
  if (t.fiberMin - e.fiber >= 1) out.push(`fiber ${r(t.fiberMin - e.fiber)} short`);
  return out;
}
