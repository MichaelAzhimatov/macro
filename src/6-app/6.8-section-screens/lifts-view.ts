// 6.8 section-screens — the Progress screen's Lifts list, as plain data
import type { Day, SetEntry } from '../../0-core/0.1-data-model/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { liftSummaries, type Library, type LiftSummary, type Target } from '../../3-progress/3.2-lift-progress/index';

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
/** No routine is wired in yet, so the hint assumes this target and says so. */
const ASSUMED: Target = { sets: 3, reps: '8-12' };

/** A set as people say it: "100 x 9", "8 reps", "30 assist x 8", "60 s". */
function setText(kind: LiftSummary['kind'], [w, r]: SetEntry): string {
  if (kind === 'timed') return `${r} s`;
  if (kind === 'assisted') return `${w} assist x ${r}`;
  if (kind === 'bodyweight') return w > 0 ? `+${w} x ${r}` : `${r} ${r === 1 ? 'rep' : 'reps'}`;
  return `${w} x ${r}`;
}

function recordLines(s: LiftSummary): string[] {
  const r = s.records;
  return [
    r.weight && `Best ${s.kind === 'assisted' ? 'assistance' : 'weight'} ${r.weight.value} (${r.weight.date})`,
    r.e1rm && `Best e1RM ${r.e1rm.value} (${r.e1rm.date})`,
    r.volume && `Best volume ${r.volume.value} (${r.volume.date}, ${r.volume.basis})`,
    ...r.repsAtWeight.map((x) => `${x.reps} reps at ${x.weight} (${x.date})`),
  ].filter((x): x is string => !!x);
}

/** The target of the first routine that has the lift, with that routine's name. */
function routineTarget(routines: Routine[], id: string): { target: Target; name: string } | undefined {
  for (const r of routines) {
    const e = r.exercises.find((x) => x.exerciseId === id);
    if (e) return { target: { sets: e.sets, reps: e.reps }, name: r.name };
  }
  return undefined;
}

/** Each lift trained in the last 28 days: name, latest top set and hint word, with sessions and new records to expand. */
export function liftsView(days: Day[], lib: Library, today: string, routines: Routine[] = []) {
  const list = liftSummaries(days, lib, { from: addDays(today, -27), to: today }, (id) => routineTarget(routines, id)?.target ?? ASSUMED);
  return {
    rows: list.map((s) => {
      const t = routineTarget(routines, s.exerciseId);
      const basis = t ? `From ${t.name}: ${t.target.sets} × ${t.target.reps}.` : `Assuming ${ASSUMED.sets} x ${ASSUMED.reps}.`;
      return {
        id: s.exerciseId,
        text: s.exercise,
        meta: `${setText(s.kind, s.topSet)} · ${s.hint}`,
        reason: `${basis} ${s.reason}`,
        sessions: [...s.sessions].reverse().map((x) => ({ date: x.date, text: x.sets.map((y) => setText(s.kind, y)).join(', ') })),
        records: recordLines(s),
      };
    }),
    empty: list.length ? null : 'No lifts logged in the last 28 days',
  };
}
