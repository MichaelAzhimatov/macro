// 6.4 workout-page — the Workout page: cover, routine, one exercise per screen, finish. Training only.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { currentPosition, type Session } from '../../2-training/2.3-live-session/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { RoutineEditor } from '../6.11-routine-editor/index';
import type { Snapshot, WorkoutApi } from '../6.5-app-state/index';
import { ExerciseScreen } from './exercise-screen';
import { FinishScreen } from './finish-screen';
import { Cover, RoutineScreen } from './routine-screen';
import { SummaryCard } from './summary-card';
import { summaryText, workoutSummary } from './summary';

export interface WorkoutProps {
  snapshot: Snapshot; workout: WorkoutApi; onChange: () => void;   // onChange: the app re-reads its snapshot
  restTimer?: (seconds: number, dismiss: () => void, startedAt: number) => ComponentChildren;
  onStar?: (id: string) => void;   // star or unstar a favourite exercise (6.5 toggleFavourite)
}

type View = 'cover' | 'routine' | 'exercise' | 'finish' | 'edit';

export function WorkoutPage({ snapshot: s, workout: w, onChange, restTimer, onStar }: WorkoutProps) {
  const [view, setView] = useState<View>(s.session ? 'exercise' : 'cover');   // a stored session reopens where you were
  const [rid, setRid] = useState('');
  const [editing, setEditing] = useState<Routine | undefined>();   // the routine in the editor; none means a new one
  const [extras, setExtras] = useState<string[]>([]);
  const [at, setAt] = useState(() => (s.session && currentPosition(s.session)?.exercise) || 0);
  const [rest, setRest] = useState<{ seconds: number; startedAt: number } | null>(null);   // lives here so the clock survives leaving the exercise screen
  const [summary, setSummary] = useState<string | null>(null);   // shown once after Finish
  const stars = onStar ? { ids: new Set(s.favourites), toggle: (id: string) => { onStar(id); onChange(); } } : undefined;
  const routine = s.routines.find((r) => r.id === rid);
  const session = s.session;
  const to = (v: View) => setView(v);
  const act = (f: (x: Session) => Session) => { w.change(f); onChange(); };
  const start = (id: string | null) => { w.start(id, extras); setExtras([]); setAt(0); onChange(); to('exercise'); };
  const leave = () => { setRid(''); to('cover'); onChange(); };

  if (session && (view === 'exercise' || view === 'finish')) {
    return view === 'finish'
      ? <FinishScreen session={session} routine={s.routines.find((r) => r.id === session.routineId)}
          onDone={(save, name) => { setSummary(summaryText(workoutSummary(session, s.days, s.lib, new Date()))); w.finish(save, name); setRest(null); leave(); }} onDiscard={() => { w.discard(); setRest(null); leave(); }} onBack={() => to('exercise')} />
      : <ExerciseScreen session={session} lib={s.lib} days={s.days} at={Math.min(at, Math.max(0, session.exercises.length - 1))} setAt={setAt}
          act={act} addAfter={(id, i) => { w.addToSession(id, i); onChange(); }} onFinish={() => to('finish')} restTimer={restTimer} rest={rest} setRest={setRest} stars={stars} />;
  }
  if (summary) return <SummaryCard text={summary} onClose={() => setSummary(null)} />;
  if (view === 'edit') {
    return <RoutineEditor routine={editing} lib={s.lib}
      onClose={(id) => { if (id) { setRid(id); to('routine'); onChange(); } else leave(); }}   // back to that routine, or the cover
      onSave={(r) => { const res = w.saveRoutine(r); onChange(); return res; }} onDelete={(id) => { w.deleteRoutine(id); onChange(); }} />;
  }
  if (view === 'routine' && routine) {
    return <RoutineScreen routine={routine} lib={s.lib} days={s.days} extras={extras} onAdd={(id) => setExtras([...extras, id])}
      onStart={() => start(routine.id)} onEdit={() => { setEditing(routine); to('edit'); }} onBack={() => { setExtras([]); to('cover'); }} stars={stars} />;
  }
  return <Cover routines={s.routines} days={s.days} today={s.today} onOpen={(id) => { setRid(id); to('routine'); }} onNew={() => start(null)} onNewRoutine={() => { setEditing(undefined); to('edit'); }} />;
}
