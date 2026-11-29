// 6.4 workout-page — one exercise per screen: set lines, add set, skip, move, add exercise, finish
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import {
  addSet, completeSet, currentPosition, editSet, moveExercise, nextSetType, restFor, setRpe, setType, skipExercise, supersetNext, uncompleteSet, type Session,
} from '../../2-training/2.3-live-session/index';
import { unlockAudio } from '../../2-training/2.4-rest-timer/index';
import type { Day } from '../../0-core/0.1-data-model/index';
import { Button, Heading, Label, Note } from '../6.0-design/index';
import { ExerciseProgress } from '../6.13-exercise-progress/index';
import { AddExercise } from './add-exercise';
import { SetLine } from './set-line';
import { ExerciseExtras } from './extras';
import { HowTo } from './how-to';
import { exerciseHeader, hintLine, noteOf, setLabel, type Stars } from './workout-view';

interface Props {
  session: Session; lib: Library; days: Day[]; at: number; setAt: (i: number) => void;
  act: (f: (s: Session) => Session) => void; addAfter: (id: string, at: number) => void;
  onFinish: () => void;
  /** The rest clock (2.4): gets the rest seconds, a way to dismiss itself, and when the set was ticked. */
  restTimer?: (seconds: number, dismiss: () => void, startedAt: number) => ComponentChildren;
  rest: { seconds: number; startedAt: number } | null; setRest: (r: { seconds: number; startedAt: number } | null) => void;   // kept by the page, so leaving this screen never restarts the clock
  stars?: Stars;
}

export function ExerciseScreen({ session, lib, days, at, setAt, act, addAfter, onFinish, restTimer, rest, setRest, stars }: Props) {
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState(false);   // this exercise's Progress; the rest clock stays mounted above it
  const n = session.exercises.length, e = session.exercises[at];
  const open = (s: Session) => { const p = currentPosition(s); if (p) setAt(p.exercise); };   // the next undone set's exercise
  const done = (j: number) => {
    const s = e!.sets[j]!;
    if (s.done) { act((x) => uncompleteSet(x, at, j)); return; }   // the tick toggles
    const next = completeSet(session, at, j, { weight: s.weight, reps: s.reps }, new Date());
    act(() => next);
    unlockAudio();   // phones allow sound only after a tap, and this is that tap
    const secs = restFor(next, at, j);   // a warm-up row: a short rest; in a superset: only after the last exercise of the group
    if (secs !== null) setRest({ seconds: secs, startedAt: Date.now() });
    const mate = supersetNext(next, at, j);
    if (mate !== null) setAt(mate);   // the next exercise of the superset
    else if (next.exercises[at]!.sets.every((r) => r.done)) open(next);   // last set done: the next exercise opens by itself
  };
  const clock = rest && restTimer?.(rest.seconds, () => setRest(null), rest.startedAt);
  const move = (to: number) => { act((s) => moveExercise(s, at, to)); setAt(to); };
  return (
    <main>
      {clock}
      {viewing && e
        ? <ExerciseProgress inline days={days} lib={lib} exerciseId={e.exerciseId} variant={e.variant} onBack={() => setViewing(false)} />   // the clock above keeps its place in the tree, so +/-15 survives
        : <>
        <div>
          <Button ghost onTap={() => setAt(Math.max(0, at - 1))}>‹</Button>
          <Label>{n ? `${at + 1} / ${n}` : 'no exercises'}</Label>
          <Button ghost onTap={() => setAt(Math.min(n - 1, at + 1))}>›</Button>
        </div>
        {e && <Heading>{exerciseHeader(e)}</Heading>}
        {e && noteOf(lib, e) && <Note>{noteOf(lib, e)}</Note>}
        {e && <Button ghost onTap={() => setViewing(true)}>Progress</Button>}
        {e && stars && <Button ghost onTap={() => stars.toggle(e.exerciseId)}>{stars.ids.has(e.exerciseId) ? '★ Favourite' : '☆ Favourite'}</Button>}
        {e && <HowTo id={e.exerciseId} />}
        {e?.skipped && <div><Label>Skipped</Label> <Button ghost onTap={() => act((s) => skipExercise(s, at, false))}>Undo skip</Button></div>}
        {e && e.group !== undefined && <div><Label>Superset {e.group}</Label></div>}
        {e && e.sets.map((s, j) => (e.skipped && !s.done ? null : (
          <SetLine key={j} n={j} label={setLabel(e.sets, j)} hint={j === e.sets.findIndex((r) => r.t !== 'w') ? hintLine(days, lib, e) : null} set={s} bodyweight={!!e.bodyweight} plates={!!e.barbell}
            onChange={(v) => act((x) => editSet(x, at, j, v))} onType={() => act((x) => setType(x, at, j, nextSetType(s.t)))} onRpe={(v) => act((x) => setRpe(x, at, j, v))} onDone={() => done(j)} />
        )))}
        {e && !e.skipped && <Button ghost onTap={() => act((s) => addSet(s, at))}>+ Add set</Button>}
        {e && <ExerciseExtras session={session} at={at} act={act} />}
        {e && !e.skipped && <Button ghost onTap={() => { const s = skipExercise(session, at); act(() => s); open(s); }}>Skip exercise</Button>}
        {e && at > 0 && <Button ghost onTap={() => move(at - 1)}>Move up</Button>}
        {e && at < n - 1 && <Button ghost onTap={() => move(at + 1)}>Move down</Button>}
        {adding
          ? <AddExercise lib={lib} stars={stars} onPick={(id) => { addAfter(id, at + 1); setAdding(false); setAt(at + 1); }} onCancel={() => setAdding(false)} />
          : <Button ghost onTap={() => setAdding(true)}>+ Add exercise</Button>}
        {!currentPosition(session) && n > 0 && <div><Label>All sets done</Label></div>}
        <Button onTap={onFinish}>Finish workout</Button>
        </>}
    </main>
  );
}
