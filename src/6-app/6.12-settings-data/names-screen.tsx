// 6.12 settings-data — settle the exercise names in your log: confirm a guess, pick another, or add your own
import { useState } from 'preact/hooks';
import { searchExercises } from '../../2-training/2.1-exercise-library/index';
import type { App, Snapshot } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label, Row, TextBox } from '../6.0-design/index';
import { nameRows } from './preview';

export function NamesSection({ snapshot: s, app, onChange }: { snapshot: Snapshot; app: App; onChange: () => void }) {
  const [picking, setPicking] = useState<string | null>(null);   // the logged name being matched by hand
  const [q, setQ] = useState('');
  const [refused, setRefused] = useState('');
  const rows = nameRows(s.days, s.lib);
  const settle = (f: () => { error: string | null }) => { const r = f(); setRefused(r.error ?? ''); if (!r.error) { setPicking(null); setQ(''); } onChange(); };
  return (
    <Card>
      <Heading>Exercise names</Heading>
      {refused && <Flag>{refused}</Flag>}
      {s.aliases.map((a) => (
        <div key={a.name}>
          <Row text={a.name} meta={`is ${s.lib.byId.get(a.id)?.name ?? a.id}`} />
          <Button ghost onTap={() => { app.removeAlias(a.name); setRefused(''); onChange(); }}>Remove</Button>
        </div>
      ))}
      {rows.length === 0 && <div><Label>Every exercise name in your log is recognised.</Label></div>}
      {rows.map((r) => (
        <div key={r.name}>
          <Row text={r.name} meta={r.suggestion ? `looks like ${r.suggestion.name}${r.suggestion.variant ? ` (${r.suggestion.variant})` : ''}` : 'not recognised'} />
          {r.suggestion && <Button onTap={() => settle(() => app.confirmAlias(r.name, r.suggestion!.id))}>Yes, that's {r.suggestion.name}</Button>}
          <Button ghost onTap={() => setPicking(picking === r.name ? null : r.name)}>Pick another</Button>
          <Button ghost onTap={() => settle(() => app.addCustomExercise(r.name))}>Add as custom exercise</Button>
          {picking === r.name && (
            <div>
              <TextBox placeholder="search exercises" onSubmit={(t) => { setQ(t); return false; }} />
              {searchExercises(s.lib, q, 6).map((e) => <Card key={e.id} onTap={() => settle(() => app.confirmAlias(r.name, e.id))}><Row text={e.name} meta={e.equipment} /></Card>)}
            </div>
          )}
        </div>
      ))}
    </Card>
  );
}
