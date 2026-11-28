// 6.13 exercise-progress — one exercise's history: pick a metric, see the chart and the trend in words, tap a point for its sets
import { useMemo, useState } from 'preact/hooks';
import type { Day } from '../../0-core/0.1-data-model';
import type { Library } from '../../2-training/2.1-exercise-library';
import { dayLabel, sessionPoints, setRows, type Metric } from '../../3-progress/3.7-workout-sets';
import { Button, Card, Chart, Choice, Heading, Label } from '../6.0-design';
import { availableMetrics, exerciseView, pickMetric, pointLines, skippedNote } from './progress-view';

interface Props {
  days: Day[]; lib: Library; exerciseId: string; variant?: string | null; onBack: () => void;
  inline?: boolean;   // sits inside the caller's <main> (the Workout page keeps its rest clock above), instead of being a page of its own
  showSkipped?: boolean;   // the "entries not counted" line: for the Home side only, never mid-workout
}   // variant: undefined or null is the plain lift

export function ExerciseProgress({ days, lib, exerciseId, variant: v0 = null, onBack, inline, showSkipped }: Props) {
  const variant = v0?.trim().toLowerCase() || null;   // rows keep variants lower-cased
  const { rows, skipped } = useMemo(() => setRows(days, lib), [days, lib]);
  const points = useMemo(() => sessionPoints(rows, exerciseId, variant), [rows, exerciseId, variant]);
  const name = `${lib.byId.get(exerciseId)?.name ?? exerciseId}${variant ? ` (${variant})` : ''}`;
  const [metric, setMetric] = useState<Metric>('load');
  const [picked, setPicked] = useState<number | null>(null);   // index among the points shown; the latest session by default
  const metrics = availableMetrics(points);
  const shownMetric = pickMetric(points, metric);
  const v = exerciseView(points, shownMetric, name);
  const Root = inline ? 'div' : 'main';
  const at = picked !== null && picked < v.shown.length ? picked : v.shown.length - 1;
  const point = v.shown[at];
  return (
    <Root>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>{name}</Heading>
      {v.empty && <Label>{v.empty}</Label>}
      {metrics.length > 1 && <Choice options={metrics.map((m) => m.label)} value={metrics.find((m) => m.id === shownMetric)?.label ?? ''}
        onPick={(l) => { setMetric(metrics.find((m) => m.label === l)!.id); setPicked(null); }} />}
      {v.chart && <Chart points={v.chart.points} unit={v.chart.unit} label={v.chart.label} selected={at} onPick={setPicked} />}
      {v.trend.text && <div><b>{v.trend.text}</b></div>}
      {v.caption && <div><Label>{v.caption}</Label></div>}
      {point && (
        <Card>
          <b>{dayLabel(point.date)} {point.date.slice(0, 4)}</b>
          {pointLines(point).map((l, i) => <div key={i} class="num">{l}</div>)}
        </Card>
      )}
      {showSkipped && skippedNote(skipped) && <div><Label>{skippedNote(skipped)}</Label></div>}
    </Root>
  );
}
