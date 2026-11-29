// 6.4 workout-page — the Workout cover (routines, highlights) and a routine's own screen
import { useState } from 'preact/hooks';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { Button, Card, Heading, Label, Row, Stat, StatGrid } from '../6.0-design/index';
import { AddExercise } from './add-exercise';
import type { Stars } from './workout-view';
import { coverView, routineView } from './workout-view';
import type { Day } from '../../0-core/0.1-data-model/index';
import { ExerciseProgress } from '../6.13-exercise-progress/index';

export function Cover({ routines, days, today, onOpen, onNew, onNewRoutine }: {
  routines: Routine[]; days: Day[]; today: string; onOpen: (id: string) => void; onNew: () => void; onNewRoutine: () => void;
}) {
  const v = coverView(routines, days, today);
  return (
    <main>
      <Heading>Workout</Heading>
      <StatGrid><Stat value={String(v.thisWeek)} caption="sessions this week" /></StatGrid>
      <div><Label>Last: {v.last}</Label></div>
      {v.empty && <div><Label>{v.empty}</Label></div>}
      {v.routines.map((r) => <Card key={r.id} onTap={() => onOpen(r.id)}><Heading>{r.title}</Heading><Label>{r.meta}</Label></Card>)}
      <Button onTap={onNew}>+ New workout</Button>
      <Button ghost onTap={onNewRoutine}>+ New routine</Button>
    </main>
  );
}

/** `extras` are exercises added for this session only (offered for saving at the end). */
export function RoutineScreen({ routine, lib, days, extras, onAdd, onStart, onEdit, onBack, stars }: {
  routine: Routine; lib: Library; days: Day[]; extras: string[]; onAdd: (id: string) => void; onStart: () => void; onEdit: () => void; onBack: () => void; stars?: Stars;
}) {
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);   // an exercise's Progress; Back returns here
  if (viewing) return <ExerciseProgress days={days} lib={lib} exerciseId={viewing} onBack={() => setViewing(null)} />;
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>{routine.name}</Heading>
      {routineView(routine, lib).map((r, i) => (
        <div key={i}><Row text={r.text} meta={r.meta} /><Button ghost onTap={() => setViewing(routine.exercises[i]!.exerciseId)}>Progress</Button></div>
      ))}
      {extras.map((id, i) => <Row key={`x${i}`} text={lib.byId.get(id)?.name ?? id} meta="added for today" />)}
      {adding
        ? <AddExercise lib={lib} stars={stars} onPick={(id) => { onAdd(id); setAdding(false); }} onCancel={() => setAdding(false)} />
        : <Button ghost onTap={() => setAdding(true)}>+ Add exercise</Button>}
      <Button onTap={onStart}>Start</Button>
      <Button ghost onTap={onEdit}>Edit</Button>
    </main>
  );
}
