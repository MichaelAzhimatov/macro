// 6.4 workout-page — the extras under an exercise's sets: a note for this session, warm-up rows, and the superset buttons
import { addWarmups, canSupersetWithNext, setNote, supersetWithNext, ungroup, type Session } from '../../2-training/2.3-live-session/index';
import { Block, Button, Field, Label } from '../6.0-design/index';

interface Props { session: Session; at: number; act: (f: (s: Session) => Session) => void }

export function ExerciseExtras({ session, at, act }: Props) {
  const e = session.exercises[at];
  if (!e) return null;
  const canWarm = !e.skipped && !!e.barbell && !e.sets.some((r) => r.t === 'w') && e.sets.some((r) => r.weight > 0);
  return (
    <>
      <Block><Field label="Note for this exercise" value={e.note ?? ''} hint="seat 4, grip wide" onInput={(v) => act((s) => setNote(s, at, v))} /></Block>   {/* its own row, not beside "+ Add set" */}
      {canWarm && <Button ghost onTap={() => act((s) => addWarmups(s, at))}>Add warm-up sets</Button>}
      {e.group !== undefined && <div><Label>Superset {e.group}: rest comes after the last exercise of the group</Label></div>}
      {e.group !== undefined && <Button ghost onTap={() => act((s) => ungroup(s, at))}>Take out of superset</Button>}
      {canSupersetWithNext(session, at) && <Button ghost onTap={() => act((s) => supersetWithNext(s, at))}>{e.group === undefined ? 'Superset with next exercise' : 'Add next exercise to superset'}</Button>}
    </>
  );
}
