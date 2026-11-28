// 6.8 section-screens — Progress screen (read-only): weight trend, raw readings, open action items
import type { Day } from '../../0-core/0.1-data-model/index';
import { Button, Flag, Heading, Label, Row, Stat, StatGrid } from '../6.0-design/index';
import { progressView } from './progress-view';
import type { ActionItem } from '../../3-progress/3.6-action-items/index';

export function ProgressScreen({ days, actions, today, onBack }: { days: Day[]; actions: ActionItem[]; today: string; onBack: () => void }) {
  const v = progressView(days, actions, today);
  return (
    <main>
      <Button ghost onTap={onBack}>Back</Button>
      <Heading>Progress</Heading>
      <StatGrid>
        {[v.weight.mean, v.weight.previous, v.weight.change].map((s) => <Stat key={s.caption} value={s.value} caption={s.caption} />)}
      </StatGrid>
      {v.noReadings ? <Label>{v.noReadings}</Label> : v.readings.map((r) => <Row key={r.meta} text={r.text} meta={r.meta} />)}
      <Heading>To do</Heading>
      {v.emptyActions && <Label>{v.emptyActions}</Label>}
      {v.actions.map((a) => (a.overdue ? <Flag key={a.id}>{a.text}</Flag> : <Row key={a.id} text={a.text} meta="" />))}
    </main>
  );
}
