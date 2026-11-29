// 6.15 health-screen — injuries, illnesses and protocols: active first; close or delete (a second tap confirms); add one
import { useState } from 'preact/hooks';
import type { HealthEntry } from '../../3-progress/3.5-health/index';
import type { App } from '../6.5-app-state/index';
import { Button, Card, Heading, Label, Row } from '../6.0-design/index';
import { EntryForm } from './entry-form';
import { entryRows } from './health-view';

export function EntriesSection({ entries, today, app, onChange }: { entries: HealthEntry[]; today: string; app: App; onChange: () => void }) {
  const [sure, setSure] = useState<string | null>(null);
  const v = entryRows(entries, today);
  return (
    <Card>
      <Heading>Injuries, illnesses and protocols</Heading>
      {v.empty && <div><Label>{v.empty}</Label></div>}
      {v.rows.map((r) => (
        <div key={r.id}>
          <Row text={`${r.title}${r.joint ? ` (${r.joint})` : ''}`} meta={`${r.active ? 'active' : 'closed'} · ${r.kind} · ${r.dates}${r.notes ? ` · ${r.notes}` : ''}`} />
          {r.active && <Button ghost onTap={() => { app.health.closeHealth(r.id, today); onChange(); }}>Close</Button>}
          <Button ghost onTap={() => { if (sure === r.id) { app.health.removeHealth(r.id); setSure(null); onChange(); } else setSure(r.id); }}>{sure === r.id ? 'Tap again to delete' : 'Delete'}</Button>
        </div>
      ))}
      <EntryForm today={today} app={app} onChange={onChange} />
    </Card>
  );
}
