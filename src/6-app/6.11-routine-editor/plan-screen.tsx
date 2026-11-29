// 6.11 routine-editor — the Plan screen (read-only): the routines and how progression works
import type { ComponentChildren } from 'preact';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { Button, Card, Heading, Label, Row } from '../6.0-design/index';
import { planView } from './plan-view';

export function PlanScreen({ routines, lib, onBack, onBuild, onFood, children }: { routines: Routine[]; lib: Library; onBack: () => void; onBuild?: () => void; onFood?: () => void; children?: ComponentChildren }) {
  const v = planView(routines, lib);
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Plan</Heading>
      {onBuild && <Button onTap={onBuild}>Build my plan</Button>}
      {onFood && <Button ghost onTap={onFood}>Food plan</Button>}
      {children /* extra cards the app adds, e.g. the 6.18 muscle map */}
      {v.empty && <Label>{v.empty}</Label>}
      {v.rows.map((r) => (
        <Card key={r.id}>
          <Heading>{r.title}</Heading>
          <Label>{r.meta}</Label>
          {r.lines.map((l, i) => <Row key={i} text={l.text} meta={l.meta} />)}
        </Card>
      ))}
      <Heading>How progression works</Heading>
      {v.rule.map((line) => <Label key={line}>{line}</Label>)}
    </main>
  );
}
