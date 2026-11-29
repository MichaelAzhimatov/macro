// 6.8 section-screens — Progress screen (read-only): weight trend, raw readings, lifts, open action items
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Day, Targets } from '../../0-core/0.1-data-model/index';
import { DayDetail } from '../6.10-day-detail/index';
import { ExerciseProgress, OverallProgress } from '../6.13-exercise-progress/index';
import { Button, Card, Flag, Heading, Label, Row, Stat, StatGrid } from '../6.0-design/index';
import { progressView } from './progress-view';
import type { ActionItem } from '../../3-progress/3.6-action-items/index';
import type { Library } from '../../3-progress/3.2-lift-progress/index';
import type { Routine } from '../../2-training/2.2-routines/index';

export function ProgressScreen({ days, actions, today, targets, lib, routines, onBack, children }: { days: Day[]; actions: ActionItem[]; today: string; targets: Targets; lib?: Library; routines?: Routine[]; onBack: () => void; children?: ComponentChildren }) {
  const [open, setOpen] = useState<string | null>(null);   // weigh-in day shown in full
  const [lift, setLift] = useState<string | null>(null);   // lift shown with its sessions and records
  const [chart, setChart] = useState<string | null>(null);   // an exercise id, or 'all': the chart screens open in place and Back returns here
  const v = progressView(days, actions, today, lib, routines);
  if (chart && lib) return chart === 'all' ? <OverallProgress days={days} lib={lib} today={today} onBack={() => setChart(null)} /> : <ExerciseProgress days={days} lib={lib} exerciseId={chart} showSkipped onBack={() => setChart(null)} />;
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Progress</Heading>
      <StatGrid>
        {[v.weight.mean, v.weight.previous, v.weight.change].map((s) => <Stat key={s.caption} value={s.value} caption={s.caption} />)}
      </StatGrid>
      {v.noReadings ? <Label>{v.noReadings}</Label> : v.readings.map((r) => {
        const day = days.find((d) => d.date === r.date);
        return (
          <Card key={r.date} onTap={() => setOpen(open === r.date ? null : r.date)}>
            <Row text={r.text} meta={r.meta} />
            {open === r.date && day && <DayDetail day={day} targets={targets} />}
          </Card>
        );
      })}
      {children /* extra cards the app adds, e.g. the 6.18 muscle map */}
      {lib && <Heading>Lifts</Heading>}
      {lib && <Button ghost onTap={() => setChart('all')}>All lifts</Button>}
      {v.lifts.empty && <Label>{v.lifts.empty}</Label>}
      {v.lifts.rows.map((l) => (
        <Card key={l.id} onTap={() => setLift(lift === l.id ? null : l.id)}>
          <Row text={l.text} meta={l.meta} />
          {lift === l.id && (
            <>
              <Label>{l.reason}</Label>
              <span onClick={(e) => e.stopPropagation()}><Button ghost onTap={() => setChart(l.id)}>Progress</Button></span>   {/* a tap here must not reach the card and close it */}
              {l.sessions.map((s) => <Row key={s.date} text={s.text} meta={s.date} />)}
              {l.records.map((x) => <Label key={x}>{x}</Label>)}
            </>
          )}
        </Card>
      ))}
      <Heading>To do</Heading>
      {v.emptyActions && <Label>{v.emptyActions}</Label>}
      {v.actions.map((a) => (a.overdue ? <Flag key={a.id}>{a.text}</Flag> : <Row key={a.id} text={a.text} meta="" />))}
    </main>
  );
}
