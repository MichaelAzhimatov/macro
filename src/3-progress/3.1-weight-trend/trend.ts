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
const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (r: { lb: number }[]) => (r.length ? round1(r.reduce((s, x) => s + x.lb, 0) / r.length) : null);

/** Windows are by calendar date: current = (today − window, today], previous = the window before. */
export function weightTrend(days: Day[], window = 14, today?: string): WeightTrend {
  const end = dayNo(today ?? days[days.length - 1]?.date ?? '');
  const all = days
    .filter((d) => typeof d?.weight?.lb === 'number' && d.weight.lb > 0)
    .map((d) => ({ date: d.date, lb: d.weight.lb as number, n: dayNo(d.date) }));
  const inRange = (lo: number, hi: number) => all.filter((r) => r.n > lo && r.n <= hi);
  const cur = inRange(end - window, end);
  const prev = inRange(end - 2 * window, end - window);
  const m = mean(cur), pm = mean(prev);
  return {
    readings: cur.map(({ date, lb }) => ({ date, lb })),
    mean: m, count: cur.length,
    previousMean: pm, previousCount: prev.length,
    change: m !== null && pm !== null ? round1(m - pm) : null,
  };
}

/** True when the window holds at least `min` readings (e.g. a decision needs 12 of 14). */
export const enoughReadings = (t: WeightTrend, min: number): boolean => t.count >= min;
