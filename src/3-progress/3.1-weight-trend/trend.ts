// 3.1 weight-trend — window means of raw weigh-ins, with how many readings each rests on
import type { Day } from '../../0-core/0.1-data-model/index';

export interface WeightTrend {
  readings: { date: string; lb: number }[];   // raw, in the current window
  mean: number | null;
  count: number;
  previousMean: number | null;
  previousCount: number;
  change: number | null;
}

const DAY = 86_400_000;
const dayNo = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY);
const validDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const round1 = (n: number) => Math.round(n * 10) / 10 + 0;   // + 0 avoids -0
const avg = (r: { lb: number }[]) => (r.length ? r.reduce((s, x) => s + x.lb, 0) / r.length : null);
const r1 = (n: number | null) => (n === null ? null : round1(n));

/** Windows are by calendar date: current = (today − window, today], previous = the window before. */
export function weightTrend(days: Day[], window = 14, today?: string): WeightTrend {
  const dated = days.filter((d) => validDate(d?.date));
  const end = dayNo(today ?? dated.reduce((m, d) => (d.date > m ? d.date : m), ''));
  const byDate = new Map<string, { date: string; lb: number }>();   // later entry wins
  for (const d of dated) {
    const lb = d.weight?.lb;
    if (typeof lb === 'number' && Number.isFinite(lb) && lb > 0) byDate.set(d.date, { date: d.date, lb });
  }
  const all = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const inRange = (lo: number, hi: number) => all.filter((r) => dayNo(r.date) > lo && dayNo(r.date) <= hi);
  const cur = inRange(end - window, end);
  const prev = inRange(end - 2 * window, end - window);
  const m = avg(cur), pm = avg(prev);
  return {
    readings: cur,
    mean: r1(m), count: cur.length,
    previousMean: r1(pm), previousCount: prev.length,
    change: m !== null && pm !== null ? round1(m - pm) : null,
  };
}

/** True when the window holds at least `min` readings (e.g. a decision needs 12 of 14). */
export const enoughReadings = (t: WeightTrend, min: number): boolean => t.count >= min;
