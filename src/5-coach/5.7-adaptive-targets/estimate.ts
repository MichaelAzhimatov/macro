// 5.7 adaptive-targets — estimated real energy use: average intake over complete days, corrected by the weight slope
import type { Day } from '../../0-core/0.1-data-model';
import { dayTotals } from '../../1-nutrition/1.3-day-totals';

export type Confidence = 'not enough data' | 'low' | 'good';
export interface Estimate {
  kcal: number | null;          // estimated energy use a day, rounded to 10
  intake: number | null;        // average logged intake a day
  lbPerWeek: number | null;     // least-squares slope of the weigh-ins
  days: number; weighIns: number; leftOut: number;
  confidence: Confidence; noisy: boolean; lines: string[];
}

const KCAL_PER_LB = 3500, NOISE = 0.01;
/** Usual-day band: outside [50 %, 200 %] of the median looks partly logged or mis-logged. */
const BAND = [0.5, 2] as const;
const MIN = { days: 14, weighIns: 5, spread: 10 };
const GOOD = { dayShare: 0.85, weighIns: 10 };
const DAY = 86_400_000;
const dayNo = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY);
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const span = (window: number) => (window % 7 === 0 ? `${window / 7} weeks` : `${window} days`);

/** Least-squares slope (lb a day) and mean of the weigh-ins. */
function slope(pts: { x: number; y: number }[]) {
  const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return { perDay: sxx ? pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx : 0, mean: my };
}

/** Intake: the `window` complete days before today (today is never finished); days outside 50–200 % of the median are left out, counted.
 *  Weight: the slope over every weigh-in from today − window to today. */
export function estimateExpenditure(days: Day[], today: string, window = 28): Estimate {
  const end = dayNo(today), age = (d: Day) => end - dayNo(d.date);
  const logged = days.filter((d) => age(d) >= 1 && age(d) <= window).map((d) => dayTotals(d).cal).filter((c) => c > 0);
  const usual = logged.length ? median(logged) : 0;
  const kept = logged.filter((c) => c >= BAND[0] * usual && c <= BAND[1] * usual), leftOut = logged.length - kept.length;
  const pts = days.filter((d) => age(d) >= 0 && age(d) <= window && typeof d.weight?.lb === 'number' && d.weight.lb > 0).map((d) => ({ x: dayNo(d.date), y: d.weight.lb! }));
  const spread = pts.length ? Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)) : 0;
  const base = { days: kept.length, weighIns: pts.length, leftOut };
  if (kept.length < MIN.days || pts.length < MIN.weighIns || spread < MIN.spread) {
    return { ...base, kcal: null, intake: null, lbPerWeek: null, confidence: 'not enough data', noisy: false, lines: [`Not enough data yet: ${kept.length} days, ${pts.length} weigh-ins.`] };
  }
  const intake = kept.reduce((s, c) => s + c, 0) / kept.length, w = slope(pts);
  const lbPerWeek = Math.round(w.perDay * 7 * 100) / 100 + 0;
  const kcal = Math.round((intake - w.perDay * KCAL_PER_LB) / 10) * 10;
  const noisy = Math.abs(w.perDay * spread) > NOISE * w.mean;
  const good = kept.length >= GOOD.dayShare * window && pts.length >= GOOD.weighIns;
  const lines = [
    `Average intake ~${fmt(intake)} kcal over ${kept.length} days; weight ${lbPerWeek > 0 ? '+' : ''}${lbPerWeek} lb a week from ${pts.length} weigh-ins ≈ ${fmt(w.perDay * KCAL_PER_LB)} kcal a day (3,500 kcal per lb, an approximation).`,
    `Estimated energy use: ~${fmt(kcal)} kcal a day.`,
    ...(leftOut ? [leftOut === 1 ? '1 day left out — it looks only partly logged or mis-logged.' : `${leftOut} days left out — they look only partly logged or mis-logged.`] : []),
    ...(noisy ? [`Weight moved a lot in ${span(window)} — the estimate may be off (water, salt, a new routine).`] : []),
  ];
  return { ...base, kcal, intake: Math.round(intake), lbPerWeek, confidence: good ? 'good' : 'low', noisy, lines };
}
