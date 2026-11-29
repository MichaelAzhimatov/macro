// 6.4 workout-page — the extras under an exercise's sets: a note for this session, warm-up rows, and the superset buttons
import { addWarmups, groupExercises, setNote, ungroup, type Session } from '../../2-training/2.3-live-session/index';
import { Button, Field, Label } from '../6.0-design/index';

interface Props { session: Session; at: number; act: (f: (s: Session) => Session) => void }

export function ExerciseExtras({ session, at, act }: Props) {
  const e = session.exercises[at];
  if (!e) return null;
  const next = session.exercises[at + 1];
  const canWarm = !e.skipped && !e.bodyweight && !e.assisted && !e.sets.some((r) => r.warmup) && e.sets.some((r) => r.weight > 0);
  return (
    <>
      <Field label="Note for this exercise" value={e.note ?? ''} hint="seat 4, grip wide" onInput={(v) => act((s) => setNote(s, at, v))} />
      {canWarm && <Button ghost onTap={() => act((s) => addWarmups(s, at))}>Add warm-up sets</Button>}
      {e.group !== undefined && <div><Label>Superset {e.group}: rest comes after the last exercise of the group</Label></div>}
      {e.group !== undefined && <Button ghost onTap={() => act((s) => ungroup(s, at))}>Take out of superset</Button>}
      {next && e.group === undefined && <Button ghost onTap={() => act((s) => groupExercises(s, [at, at + 1]))}>Superset with next exercise</Button>}
      {next && e.group !== undefined && next.group !== e.group && <Button ghost onTap={() => act((s) => groupExercises(s, [...s.exercises.flatMap((x, k) => (x.group === e.group ? [k] : [])), at + 1]))}>Add next exercise to superset</Button>}
    </>
  );
}
