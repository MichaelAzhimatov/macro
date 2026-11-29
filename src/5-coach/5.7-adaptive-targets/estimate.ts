// 5.7 adaptive-targets — estimated real energy use: average intake over logged days, corrected by the weight trend
import type { Day } from '../../0-core/0.1-data-model';
import { dayTotals } from '../../1-nutrition/1.3-day-totals';
import { weightTrend } from '../../3-progress/3.1-weight-trend';

export type Confidence = 'not enough data' | 'low' | 'good';
export interface Estimate {
  kcal: number | null;          // estimated energy use a day, rounded to 10
  intake: number | null;        // average logged intake a day
  lbPerWeek: number | null;     // weight change, last half of the window against the first
  days: number; weighIns: number; leftOut: number;
  confidence: Confidence; noisy: boolean; lines: string[];
}

const KCAL_PER_LB = 3500, PARTLY = 0.5, NOISE = 0.01;
const MIN = { days: 14, weighIns: 5, perHalf: 2 };
const GOOD = { dayShare: 0.85, weighIns: 10 };
const DAY = 86_400_000;
const back = (today: string, n: number) => new Date(Date.parse(today + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const span = (window: number) => (window % 7 === 0 ? `${window / 7} weeks` : `${window} days`);

/** Days in (today − window, today]. Days far under the usual intake (< 50 % of the median) look half-logged and are left out, counted. */
export function estimateExpenditure(days: Day[], today: string, window = 21): Estimate {
  const from = back(today, window);
  const inWindow = days.filter((d) => d.date > from && d.date <= today);
  const logged = inWindow.map((d) => dayTotals(d).cal).filter((c) => c > 0);
  const usual = logged.length ? median(logged) : 0;
  const kept = logged.filter((c) => c >= PARTLY * usual), leftOut = logged.length - kept.length;
  const weighIns = inWindow.filter((d) => typeof d.weight?.lb === 'number' && d.weight.lb > 0).length;
  const half = Math.floor(window / 2), t = weightTrend(inWindow, half, today);
  const base = { days: kept.length, weighIns, leftOut };
  if (kept.length < MIN.days || weighIns < MIN.weighIns || t.count < MIN.perHalf || t.previousCount < MIN.perHalf || t.change === null) {
    return { ...base, kcal: null, intake: null, lbPerWeek: null, confidence: 'not enough data', noisy: false, lines: [`Not enough data yet: ${kept.length} days, ${weighIns} weigh-ins.`] };
  }
  const intake = kept.reduce((s, c) => s + c, 0) / kept.length;
  const lbPerWeek = Math.round(((t.change / half) * 7) * 100) / 100 + 0;
  const kcal = Math.round((intake - (lbPerWeek * KCAL_PER_LB) / 7) / 10) * 10;
  const noisy = Math.abs(t.change) > NOISE * t.previousMean!;
  const good = kept.length >= GOOD.dayShare * window && weighIns >= GOOD.weighIns;
  const lines = [
    `Average intake ~${fmt(intake)} kcal over ${kept.length} days; weight ${lbPerWeek > 0 ? '+' : ''}${lbPerWeek} lb a week from ${weighIns} weigh-ins ≈ ${fmt((lbPerWeek * KCAL_PER_LB) / 7)} kcal a day (3,500 kcal per lb, an approximation).`,
    `Estimated energy use: ~${fmt(kcal)} kcal a day.`,
    ...(leftOut ? [leftOut === 1 ? '1 day left out — it looks only partly logged.' : `${leftOut} days left out — they look only partly logged.`] : []),
    ...(noisy ? [`Weight moved a lot in ${span(window)} — the estimate may be off (water, salt, a new routine).`] : []),
  ];
  return { ...base, kcal, intake: Math.round(intake), lbPerWeek, confidence: good ? 'good' : 'low', noisy, lines };
}
