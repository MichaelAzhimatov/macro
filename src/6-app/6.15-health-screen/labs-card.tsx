// 6.15 health-screen — lab results: add, list, delete (a second tap confirms)
import { useState } from 'preact/hooks';
import type { LabResult } from '../../3-progress/3.5-health/index';
import type { App } from '../6.5-app-state/index';
import { Button, Card, Field, Flag, Heading, Note, Row } from '../6.0-design/index';
import { blankLab, labFromForm, labRows } from './health-view';

export function LabsCard({ labs, today, app, onChange }: { labs: LabResult[]; today: string; app: App; onChange: () => void }) {
  const [f, setF] = useState(blankLab(today));
  const [error, setError] = useState('');
  const [sure, setSure] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);   // the form opens in place; Add or Cancel closes it
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const add = () => {
    const r = labFromForm(f, today);
    const problem = 'error' in r ? r.error : app.health.addLab(r.lab).error;
    setError(problem ?? '');
    if (!problem) { setF(blankLab(today)); setAdding(false); onChange(); }
  };
  const rows = labRows(labs);
  return (
    <Card>
      <Heading>Lab results</Heading>
      {rows.length === 0 && <Note>No results yet. Add a blood test (vitamin D 25-OH, ferritin, B12 ...) and it replaces the food estimate for that nutrient.</Note>}
      {rows.map((r) => (
        <div key={r.id}>
          <Row text={r.title} meta={r.meta} />
          <Button ghost onTap={() => { if (sure === r.id) { app.health.removeLab(r.id); setSure(null); onChange(); } else setSure(r.id); }}>{sure === r.id ? 'Tap again to delete' : 'Delete'}</Button>
        </div>
      ))}
      {adding ? (
        <>
          {error && <Flag>{error}</Flag>}
          <Field label="Test" value={f.test} onInput={set('test')} hint="e.g. Vitamin D 25-OH" />
          <Field label="Value" value={f.value} onInput={set('value')} inputMode="decimal" />
          <Field label="Unit" value={f.unit} onInput={set('unit')} hint="as on the result, e.g. ng/mL" />
          <Field label="Date" value={f.date} onInput={set('date')} hint="YYYY-MM-DD" />
          <Field label="Note" value={f.note} onInput={set('note')} hint="optional" />
          <Button onTap={add}>Save</Button>
          <Button ghost onTap={() => { setAdding(false); setError(''); }}>Cancel</Button>
        </>
      ) : <Button ghost onTap={() => setAdding(true)}>+ Add result</Button>}
    </Card>
  );
}
