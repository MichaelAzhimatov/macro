// 3.7 workout-sets — plain questions over points and rows: change, average, weekly totals, and the trend in words
import { valueOf, type Metric, type SessionPoint } from './points';
import type { SetRow } from './types';

const series = (points: SessionPoint[], metric: Metric) =>
  points.flatMap((p) => { const y = valueOf(p, metric); return y === null ? [] : [{ date: p.date, y, kind: p.kind }]; });
const r1 = (x: number) => Math.round(x * 10) / 10;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayLabel = (iso: string) => `${+iso.slice(8)} ${MONTH[+iso.slice(5, 7) - 1]}`;

/** First to last value; null with fewer than two sessions. */
export function change(points: SessionPoint[], metric: Metric) {
  const s = series(points, metric);
  if (s.length < 2) return null;
  const first = s[0]!.y, last = s[s.length - 1]!.y;
  return { from: s[0]!.date, first, last, abs: r1(last - first), pct: first ? r1(((last - first) / first) * 100) : 0, sessions: s.length };
}

/** Mean of a metric over every session, or since `fromDate` (inclusive); null when there are none. */
export function average(points: SessionPoint[], metric: Metric, fromDate?: string): number | null {
  const s = series(points, metric).filter((p) => !fromDate || p.date >= fromDate);
  return s.length ? r1(s.reduce((a, p) => a + p.y, 0) / s.length) : null;
}

const monday = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
};

/** Per Monday-start week: the total of volume, reps or sets, and how many days had sets. Timed work (seconds) is left out of volume and reps. */
export function weeklyTotals(rows: SetRow[], metric: 'volume' | 'reps' | 'sets' = 'volume'): { week: string; total: number; sessions: number }[] {
  const weeks = new Map<string, { total: number; days: Set<string> }>();
  for (const r of rows) {
    if (metric !== 'sets' && r.kind === 'timed') continue;
    const w = weeks.get(monday(r.date)) ?? { total: 0, days: new Set() };
    w.total += metric === 'volume' ? r.volume : metric === 'reps' ? r.reps : 1;
    w.days.add(r.date);
    weeks.set(monday(r.date), w);
  }
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([week, w]) => ({ week, total: r1(w.total), sessions: w.days.size }));
}

/** lb, reps, or s for a timed hold. */
export const unitOf = (kind: SessionPoint['kind'], metric: Metric) => (metric === 'reps' ? (kind === 'timed' ? 's' : 'reps') : 'lb');
const sign = (n: number) => (n > 0 ? '+' : '');

/**
 * Up, down or flat in plain words with the numbers (flat means under 2 %). `direction` is about strength: for assisted lifts
 * less assistance is up, and the words say so. Fewer than two sessions gives no trend, just the number.
 */
export function trend(points: SessionPoint[], metric: Metric): { direction: 'up' | 'down' | 'flat'; text: string } {
  const s = series(points, metric);
  if (!s.length) return { direction: 'flat', text: '' };
  const unit = unitOf(s[0]!.kind, metric);
  if (s.length === 1) return { direction: 'flat', text: `1 session so far: ${s[0]!.y} ${unit}` };
  const c = change(points, metric)!;
  const since = `since ${dayLabel(c.from)}, ${c.sessions} sessions`;
  if (c.abs === 0 || Math.abs(c.pct) < 2) return { direction: 'flat', text: `Flat: ${c.first} ${unit} → ${c.last} ${unit} ${since}` };
  const assisted = metric === 'load' && s[0]!.kind === 'assisted';
  const up = c.abs > 0 !== assisted;
  const what = assisted ? `${sign(c.abs)}${c.abs} ${unit} assistance ${since} (${up ? 'less is stronger' : 'more help'})` : `${sign(c.abs)}${c.abs} ${unit} ${since}`;
  return { direction: up ? 'up' : 'down', text: what };
}
