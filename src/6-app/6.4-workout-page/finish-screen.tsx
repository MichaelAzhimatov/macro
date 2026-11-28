// 6.4 workout-page — the summary, and the question about saving changes to the routine
import { useState } from 'preact/hooks';
import type { Routine } from '../../2-training/2.2-routines/index';
import { routineChanged, type Session } from '../../2-training/2.3-live-session/index';
import { Button, Card, Heading, Label, Stat, StatGrid, TextBox } from '../6.0-design/index';
import { summaryView } from './workout-view';

interface Props {
  session: Session; routine: Routine | undefined;
  onDone: (save: boolean, name?: string) => void; onDiscard: () => void; onBack: () => void;
}

export function FinishScreen({ session, routine, onDone, onDiscard, onBack }: Props) {
  const v = summaryView(session);
  const [sure, setSure] = useState(false);
  const changed = routineChanged(routine, session);
  return (
    <main>
      <Heading>{session.name}</Heading>
      <StatGrid>
        <Stat value={String(v.exercises)} caption="exercises" />
        <Stat value={String(v.sets)} caption="sets" />
        <Stat value={String(Math.round(v.volume))} caption="volume lb" />
      </StatGrid>
      {routine && changed && (
        <Card>
          <Label>Save changes to {routine.name}?</Label>
          <Button onTap={() => onDone(true)}>Save changes</Button>
          <Button ghost onTap={() => onDone(false)}>Today only</Button>
        </Card>
      )}
      {!routine && v.exercises > 0 && <TextBox placeholder="save as a workout: name it" onSubmit={(t) => onDone(true, t)} />}
      {!(routine && changed) && <Button onTap={() => onDone(false)}>{routine ? 'Done' : 'Done without saving'}</Button>}
      <Button ghost onTap={onBack}>← Back to workout</Button>
      <Button ghost onTap={() => (sure ? onDiscard() : setSure(true))}>{sure ? 'Tap again to discard' : 'Discard workout'}</Button>
    </main>
  );
}
