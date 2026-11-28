// 6.13 exercise-progress — all lifts together: weekly volume and sessions per week
import { useMemo, useState } from 'preact/hooks';
import type { Day } from '../../0-core/0.1-data-model';
import type { Library } from '../../2-training/2.1-exercise-library';
import { setRows } from '../../3-progress/3.7-workout-sets';
import { Button, Card, Chart, Heading, Label } from '../6.0-design';
import { overallView, skippedNote } from './progress-view';

export function OverallProgress({ days, lib, onBack }: { days: Day[]; lib: Library; onBack: () => void }) {
  const { rows, skipped } = useMemo(() => setRows(days, lib), [days, lib]);
  const v = useMemo(() => overallView(rows), [rows]);
  const [picked, setPicked] = useState<number | null>(null);   // a week, shared by both charts; the latest by default
  const at = picked !== null && picked < v.volume.length ? picked : v.volume.length - 1;
  return (
    <main>
      <Button ghost onTap={onBack}>Back</Button>
      <Heading>All lifts</Heading>
      {!v.volume.length && <Label>No sets logged yet.</Label>}
      {v.volume.length > 0 && (
        <>
          <Label>Total volume per week</Label>
          <Chart points={v.volume} unit="lb" label="Total volume per week" selected={at} onPick={setPicked} />
          <Label>Sessions per week</Label>
          <Chart points={v.sessions} unit="sessions" format={(y) => `${y} ${y === 1 ? 'session' : 'sessions'}`} label="Sessions per week" selected={at} onPick={setPicked} />
          <Card>{v.detail(at).map((l, i) => (i ? <div key={i} class="num">{l}</div> : <b key={i}>{l}</b>))}</Card>
          <div><Label>Weeks start Monday. Volume is load × reps; timed holds are not counted.</Label></div>
        </>
      )}
      {skippedNote(skipped) && <div><Label>{skippedNote(skipped)}</Label></div>}
    </main>
  );
}
