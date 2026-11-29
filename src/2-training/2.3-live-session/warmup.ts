// 2.3 live-session — the warm-up calculator: bar x 10, then 50 %, 70 % and 85 % of the first working load
import { BAR, PLATES } from './plates';

const STEPS: [fraction: number, reps: number][] = [[0.5, 5], [0.7, 3], [0.85, 1]];
const INCREMENT = 2 * Math.min(...PLATES);   // the smallest change the plates allow (both sides)

/** Warm-up rows for a first working load: bar x 10, then the steps, each rounded to a loadable weight. Only weights above the bar and below the working load, no repeats. */
export function warmupSets(workingLoad: number, bar = BAR): { weight: number; reps: number }[] {
  if (!(workingLoad > bar)) return [];
  const loadable = (w: number) => Math.max(bar, Math.round((w - bar) / INCREMENT) * INCREMENT + bar);
  const rows = [{ weight: bar, reps: 10 }, ...STEPS.map(([f, reps]) => ({ weight: loadable(workingLoad * f), reps }))];
  return rows.filter((r, i) => r.weight < workingLoad && rows.findIndex((x) => x.weight === r.weight) === i);
}
