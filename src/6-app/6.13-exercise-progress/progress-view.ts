// 6.13 exercise-progress — the screens' numbers and words as plain data (no DOM)
import { dayLabel, trend, unitOf, valueOf, weekStart, weeklyTotals, type Metric, type SessionPoint, type SetRow } from '../../3-progress/3.7-workout-sets';
import type { ChartPoint } from '../6.0-design';

export const METRICS: { id: Metric; label: string }[] = [
  { id: 'load', label: 'Load' }, { id: 'reps', label: 'Reps' }, { id: 'e1rm', label: 'e1RM' }, { id: 'volume', label: 'Volume' },
];

/**
 * Only metrics with a non-zero number somewhere: no e1RM for pull-ups, no Load while a pull-up has no added weight.
 * A timed hold has one number, the longest hold: "Time" (its volume would only repeat it).
 */
export const availableMetrics = (points: SessionPoint[]) =>
  points[0]?.kind === 'timed'
    ? [{ id: 'reps' as Metric, label: 'Time' }]
    : METRICS.filter((m) => points.some((p) => (valueOf(p, m.id) ?? 0) !== 0));

/** The wanted metric if it has data, else the first one that has. */
export const pickMetric = (points: SessionPoint[], wanted: Metric): Metric => {
  const ok = availableMetrics(points);
  return ok.some((m) => m.id === wanted) ? wanted : ok[0]?.id ?? 'load';
};

const CAPTION: Record<Metric, (kind: SessionPoint['kind']) => string> = {
  load: (k) => (k === 'assisted' ? 'Assistance in the best set: less is stronger.' : 'Heaviest set each session.'),
  reps: (k) => (k === 'bodyweight' ? 'Total reps per session (bodyweight lift).' : k === 'timed' ? 'Longest hold each session, in seconds.' : 'Reps in the heaviest set.'),
  e1rm: () => 'Best estimated one-rep max (Epley), from sets of 1 to 12 reps.',
  volume: (k) => (k === 'timed' ? 'Seconds held, summed over the session.' : 'Load × reps, summed over the session (body weight for bodyweight lifts).'),
};

/** What one metric looks like on screen: chart points (none below two sessions), the trend words, a caption. */
export function exerciseView(points: SessionPoint[], metric: Metric, name: string) {
  if (!points.length) return { empty: `No sets logged yet for ${name}.`, chart: null, trend: { direction: 'flat' as const, text: '' }, caption: '', shown: [] as SessionPoint[] };
  const shown = points.filter((p) => valueOf(p, metric) !== null);
  const label = availableMetrics(points).find((m) => m.id === metric)?.label ?? METRICS.find((m) => m.id === metric)!.label;
  const chart = shown.length > 1
    ? { points: shown.map((p): ChartPoint => ({ x: dayLabel(p.date), y: valueOf(p, metric)! })), unit: unitOf(shown[0]!.kind, metric, shown[0]!.basis), label: `${name}, ${label} by date` }
    : null;
  return { empty: null, chart, trend: trend(points, metric), caption: CAPTION[metric](points[0]!.kind), shown };
}

/** One set as people say it: "185 × 8", "30 assist × 8", "+25 × 6", "10 reps", "60 s". */
export function pointLines(p: SessionPoint): string[] {
  return p.sets.map(([w, r]) => {
    if (p.kind === 'timed') return `${r} s`;
    if (p.kind === 'assisted') return `${w} assist × ${r}`;
    if (p.kind === 'bodyweight') return w > 0 ? `+${w} × ${r}` : `${r} ${r === 1 ? 'rep' : 'reps'}`;
    return `${w} × ${r}`;
  });
}

export const skippedNote = (n: number) =>
  n > 0 ? `${n} logged ${n === 1 ? 'entry' : 'entries'} not counted (name not confirmed — Settings › Exercise names)` : null;

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export const uncountedNote = (n: number) => (n > 0 ? `${n} ${n === 1 ? 'session' : 'sessions'} without a body weight not counted` : null);

/** Calendar weeks from the first logged week to `today`, at most 26 (empty weeks as zero): volume and sessions as chart points, and a tapped week's numbers. */
export function overallView(rows: SetRow[], today: string) {
  const first = rows.reduce((a, r) => (r.date < a ? r.date : a), today);
  const count = Math.min(26, Math.max(1, Math.round((Date.parse(weekStart(today)) - Date.parse(weekStart(first))) / 604_800_000) + 1));   // from the first logged week, at most 26
  const weeks = weeklyTotals(rows, 'volume', { to: today, weeks: count });
  const sets = new Map(weeklyTotals(rows, 'sets', { to: today, weeks: count }).map((w) => [w.week, w.total]));
  return {
    empty: !weeks.some((w) => w.sessions > 0),
    uncounted: weeks.reduce((a, w) => a + w.uncounted, 0),
    volume: weeks.map((w): ChartPoint => ({ x: dayLabel(w.week), y: w.total })),
    sessions: weeks.map((w): ChartPoint => ({ x: dayLabel(w.week), y: w.sessions })),
    detail: (i: number) => {
      const w = weeks[i]!;
      return [`Week of ${dayLabel(w.week)}`, `Volume ${Math.round(w.total).toLocaleString('en-US')} lb`, plural(w.sessions, 'session'), plural(sets.get(w.week) ?? 0, 'set')];
    },
  };
}
