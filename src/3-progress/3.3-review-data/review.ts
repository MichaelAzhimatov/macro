// 3.3 review-data — gathers the numbers for a 14-day review; data only, never a verdict
import type { Day, Macros, Targets } from '../../0-core/0.1-data-model/index';
import { dayTotals, itemisedShare } from '../../1-nutrition/1.3-day-totals/index';
import { guardrails } from '../../1-nutrition/1.4-guardrails/index';
import { weightTrend, type WeightTrend } from '../3.1-weight-trend/index';
import { liftSummaries, type LiftSummary, type Library, type Target } from '../3.2-lift-progress/index';

export interface Period {
  from: string; to: string;
  daysLogged: number;                       // complete days: at least one meal
  avg: Macros | null;                       // over complete days only
  shares: { protein: number; carb: number; fat: number } | null;   // % of macro calories
  itemised: number | null;                  // calorie-weighted itemised share 0-100
  sessions: number;
}
export interface ReviewData {
  label: 'DATA — not a conclusion';
  window: { from: string; to: string };
  current: Period;
  previous: Period;
  weight: WeightTrend & { to: string };     // ends today, unlike the food windows
  flagsSummary: Record<string, number>;     // "nutrient:direction:window" -> review days raised
  skipped: number;                          // input days ignored: invalid date, or overwritten by a later duplicate
  notes: { date: string; text: string }[];
  lifts: LiftSummary[];                     // each lift trained in the window: sessions, top set, new records, hint (when a target is known)
}

const DAY = 86_400_000;
const valid = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const r1 = (n: number) => Math.round(n * 10) / 10;
const KEYS: (keyof Macros)[] = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'];
const hasMeal = (d: Day) => Array.isArray(d.meals) && d.meals.some((m) => !!m && typeof m === 'object');

/** Calorie-weighted mean of the days' itemised shares (consistent with 1.3 inside a day); 0 when there are no calories. */
function itemisedAcross(days: Day[], totals: Macros[]): number {
  const cal = totals.reduce((s, t) => s + t.cal, 0);
  return cal > 0 ? Math.round(days.reduce((s, d, i) => s + itemisedShare(d) * totals[i]!.cal, 0) / cal) : 0;
}

function period(byDate: Day[], from: string, to: string): Period {
  const inside = byDate.filter((d) => d.date >= from && d.date <= to);
  const done = inside.filter(hasMeal);
  const base = { from, to, daysLogged: done.length, sessions: inside.filter((d) => d.session).length };
  if (!done.length) return { ...base, avg: null, shares: null, itemised: null };
  const totals = done.map(dayTotals);
  const mean = (k: keyof Macros) => totals.reduce((s, t) => s + t[k], 0) / done.length;   // unrounded
  const avg = Object.fromEntries(KEYS.map((k) => [k, r1(mean(k))])) as unknown as Macros;
  const kcal = { protein: mean('protein') * 4, carb: mean('carb') * 4, fat: mean('fat') * 9 };
  const sum = kcal.protein + kcal.carb + kcal.fat;
  const pct = (n: number) => Math.round((n / sum) * 100);
  return {
    ...base, avg,
    shares: sum > 0 ? { protein: pct(kcal.protein), carb: pct(kcal.carb), fat: pct(kcal.fat) } : null,
    itemised: itemisedAcross(done, totals),
  };
}

/** Review days on which each guardrail rule was raised, judging each day as if it had just ended. */
function summariseFlags(days: Day[], targets: Targets, from: string, to: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const f of guardrails(days, targets, addDays(d, 1))) {
      const key = `${f.nutrient}:${f.direction}:${f.window}`;
      out[key] = (out[key] ?? 0) + 1;
    }
  }
  return out;
}

/** `lifts`: pass the exercise library (and routine targets, for the hint) to include the lift summaries. */
export function reviewData(days: Day[], targets: Targets, today: string, window = 14, lifts?: { lib: Library; targetFor?: (exerciseId: string) => Target | undefined }): ReviewData {
  if (!valid(today)) throw new Error(`reviewData: invalid today "${today}", expected a real YYYY-MM-DD date`);
  if (!Number.isInteger(window) || window < 1) throw new Error(`reviewData: window must be a whole number of days, got ${window}`);
  const byDate = new Map<string, Day>();   // duplicate dates: the later entry wins
  for (const d of days) if (valid(d?.date)) byDate.set(d.date, d);
  const sorted = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const to = addDays(today, -1), from = addDays(to, 1 - window);
  return {
    label: 'DATA — not a conclusion',
    window: { from, to },
    current: period(sorted, from, to),
    previous: period(sorted, addDays(from, -window), addDays(from, -1)),
    weight: { ...weightTrend(sorted, window, today), to: today },
    flagsSummary: summariseFlags(sorted, targets, from, to),
    skipped: days.length - sorted.length,
    notes: sorted.filter((d) => d.date >= from && d.date <= to && typeof d.notes === 'string' && d.notes.trim())
      .map((d) => ({ date: d.date, text: d.notes.trim() })),
    lifts: lifts ? liftSummaries(sorted, lifts.lib, { from, to }, lifts.targetFor) : [],
  };
}
