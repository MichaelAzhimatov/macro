// 6.12 settings-data — import an old HTML log: pick, preview, optional backup, then merge by date
import { useState } from 'preact/hooks';
import type { Day } from '../../0-core/0.1-data-model/index';
import { importLegacyLog } from '../../0-core/0.3-import-export/index';
import type { App, Snapshot } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label } from '../6.0-design/index';
import { downloadText, FilePicker } from './file-pick';
import { exportFileName, previewLog } from './preview';

export function ImportLog({ snapshot: s, app, onChange }: { snapshot: Snapshot; app: App; onChange: () => void }) {
  const [parsed, setParsed] = useState<{ days: Day[]; errors: string[] } | null>(null);
  const [done, setDone] = useState('');
  const read = (text: string) => {
    setDone('');
    try { setParsed(importLegacyLog(text)); } catch (e) { setParsed({ days: [], errors: [`Could not read the file: ${(e as Error).message}`] }); }
  };
  const p = parsed && previewLog(s.days, parsed);
  return (
    <Card>
      <Heading>Import old log</Heading>
      <FilePicker label="Choose the .html log" accept=".html,text/html" onText={read} />
      {done && <div><Label>{done}</Label></div>}
      {p && (
        <>
          <div><Label>In the file: {p.days} days · {p.meals} meals · {p.workouts} workouts · {p.weighIns} weigh-ins</Label></div>
          <div><Label>New here: {p.added} days added · {p.merged} merged · {p.newMeals} new meals · {p.newWorkouts} new workouts</Label></div>
          {p.conflicts.map((c) => <Flag key={c}>{c}</Flag>)}
          {p.warnings.map((w) => <Flag key={w}>{w}</Flag>)}
          <Button ghost onTap={() => downloadText(`macro-backup-${s.today}.json`, app.exportAll())}>Download a backup first</Button>
          <Button onTap={() => {
            const r = app.importDays(parsed.days);
            setDone(`Imported: ${r.added} days added, ${r.merged} merged, ${r.newMeals} new meals.`);
            setParsed(null);
            onChange();
          }}>Import</Button>
          <Button ghost onTap={() => setParsed(null)}>Cancel</Button>
        </>
      )}
    </Card>
  );
}
