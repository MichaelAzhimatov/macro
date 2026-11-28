// 6.8 section-screens — Health screen (read-only): active entries first, then the rest
import { Button, Card, Heading, Label } from '../6.0-design/index';
import { healthView, type HealthRow } from './health-view';
import type { HealthEntry } from '../../3-progress/3.5-health/index';

const Rows = ({ title, rows }: { title: string; rows: HealthRow[] }) => rows.length ? (
  <>
    <Label>{title}</Label>
    {rows.map((r) => (
      <Card key={r.id}>
        <Heading>{r.title}</Heading>
        <Label>{r.kind} · {r.dates}</Label>
        {r.notes && <div>{r.notes}</div>}
      </Card>
    ))}
  </>
) : null;

export function HealthScreen({ entries, today, onBack }: { entries: HealthEntry[]; today: string; onBack: () => void }) {
  const v = healthView(entries, today);
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Health</Heading>
      {v.empty && <Label>{v.empty}</Label>}
      <Rows title="Active" rows={v.active} />
      <Rows title="Closed" rows={v.closed} />
    </main>
  );
}
