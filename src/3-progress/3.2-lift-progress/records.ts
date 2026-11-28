// 3.2 lift-progress — personal records: best weight, reps at each weight, e1RM and volume, each with its date
import type { LiftSession } from './history';

export interface Best { value: number; date: string }
export interface Records {
  weight: Best | null;
  repsAtWeight: { weight: number; reps: number; date: string }[];   // best reps at each weight, strongest weight first
  e1rm: Best | null;
  volume: (Best & { basis: LiftSession['volumeBasis'] }) | null;  // among sessions measured like the latest one
}

/** The best value and the first date it was reached; only a strict improvement moves it. */
function best<T>(items: T[], value: (t: T) => number | null, date: (t: T) => string, lowerIsBetter = false): Best | null {
  let out: Best | null = null;
  for (const t of items) {
    const v = value(t);
    if (v !== null && (!out || (lowerIsBetter ? v < out.value : v > out.value))) out = { value: v, date: date(t) };
  }
  return out;
}

/** Records over a lift's history (oldest first). For assisted lifts the weight is assistance, so less is better. */
export function personalRecords(history: LiftSession[]): Records {
  const last = history[history.length - 1];
  const assisted = last?.kind === 'assisted';
  const weight = best(history, (s) => (assisted || s.top[0] > 0 ? s.top[0] : null), (s) => s.date, assisted);
  const perWeight = new Map<number, { weight: number; reps: number; date: string }>();
  for (const s of history) {
    for (const [w, r] of s.sets) {
      const cur = perWeight.get(w);
      if (!cur || r > cur.reps) perWeight.set(w, { weight: w, reps: r, date: s.date });
    }
  }
  const sameBasis = history.filter((s) => s.volumeBasis === last?.volumeBasis);
  const volume = best(sameBasis, (s) => s.volume, (s) => s.date);
  return {
    weight,
    repsAtWeight: [...perWeight.values()].sort((a, b) => (assisted ? a.weight - b.weight : b.weight - a.weight)),
    e1rm: best(history, (s) => s.e1rm, (s) => s.date),
    volume: volume && { ...volume, basis: last!.volumeBasis },
  };
}
