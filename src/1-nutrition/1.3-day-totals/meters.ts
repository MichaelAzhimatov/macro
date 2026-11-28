// 1.3 day-totals — the day against its targets: meters, where the calories come from, and a pace check
import type { Macros, Targets } from '../../0-core/0.1-data-model/index';

const PER_G = { protein: 4, carb: 4, fat: 9 } as const;   // kcal per gram
const DONE = 0.92;   // from here the day counts as finished: a "low" can show, and the pace line stops
const n = (x: number) => Math.round(x).toLocaleString('en-US');

/** Six meters. While the day is still in progress nothing is `low` (the pace line says who is behind); only `high` shows. */
export function macroMeters(t: Macros, g: Targets) {
  const finished = t.cal >= DONE * g.cal;
  const row = (label: string, eaten: number, target: number, unit: string, kind: 'range' | 'ceiling' | 'floor') => {
    const ratio = eaten / target;
    const state = kind !== 'floor' && ratio > (kind === 'range' ? 1.2 : 1) ? 'high' : kind !== 'ceiling' && finished && ratio < 0.8 ? 'low' : 'good';
    return { label, text: `${n(eaten)} / ${n(target)}${unit}`, ratio, state } as const;
  };
  return [
    row('Calories', t.cal, g.cal, '', 'range'), row('Protein', t.protein, g.protein, ' g', 'range'),
    row('Carbs', t.carb, g.carb, ' g', 'range'), row('Fat', t.fat, g.fat, ' g', 'range'),
    row('Sugar', t.sugar, g.sugarMax, ' g', 'ceiling'), row('Fiber', t.fiber, g.fiberMin, ' g', 'floor'),
  ];
}

/** Share of calories from protein, carbs and fat as whole percentages that add to exactly 100; null when none are logged. */
export function calorieSplit(t: Macros): { protein: number; carb: number; fat: number } | null {
  const kcal = { protein: t.protein * PER_G.protein, carb: t.carb * PER_G.carb, fat: t.fat * PER_G.fat };
  const total = kcal.protein + kcal.carb + kcal.fat;
  if (!(total > 0)) return null;
  const keys = ['protein', 'carb', 'fat'] as const;
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor((kcal[k] * 100) / total)])) as Record<(typeof keys)[number], number>;
  const byRemainder = [...keys].sort((a, b) => ((kcal[b] * 100) % total) / total - ((kcal[a] * 100) % total) / total);
  const leftover = 100 - keys.reduce((s, k) => s + out[k], 0);
  for (let i = 0; i < leftover; i++) out[byRemainder[i]!]++;   // the largest remainders get the leftover points
  return out;
}

/** One line while the day is in progress: the biggest gap (at least 10 points) between a nutrient's share of its target and the day's calories. */
export function paceLine(t: Macros, g: Targets): string | null {
  const day = t.cal / g.cal;
  if (!(t.cal > 0) || day >= DONE) return null;
  const pct = (x: number) => Math.round(x * 100);
  const gaps = [
    { name: 'Fat', share: t.fat / g.fat, hot: true }, { name: 'Sugar', share: t.sugar / g.sugarMax, hot: true },
    { name: 'Protein', share: t.protein / g.protein, hot: false }, { name: 'Fiber', share: t.fiber / g.fiberMin, hot: false },
  ].map((x) => ({ ...x, gap: x.hot ? x.share - day : day - x.share }));
  const worst = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
  return worst.gap >= 0.1 - 1e-9 ? `${worst.name} running ${worst.hot ? 'hot' : 'behind'} — ${pct(worst.share)} % of target at ${pct(day)} % of calories` : null;
}
