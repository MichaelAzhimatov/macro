// 6.4 workout-page — find an exercise in the library and pick it
import { useState } from 'preact/hooks';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import { Button, Card, Label, Row, TextBox } from '../6.0-design/index';
import { searchRows } from './workout-view';

export function AddExercise({ lib, onPick, onCancel }: { lib: Library; onPick: (id: string) => void; onCancel: () => void }) {
  const [q, setQ] = useState('');
  const rows = searchRows(lib, q);
  return (
    <div>
      <TextBox placeholder="search exercises" onSubmit={(t) => { setQ(t); return false; }} />
      {q && rows.length === 0 && <div><Label>No exercise matches “{q}”</Label></div>}
      {rows.map((r) => <Card key={r.id} onTap={() => onPick(r.id)}><Row text={r.text} meta={r.meta} /></Card>)}
      <Button ghost onTap={onCancel}>Cancel</Button>
    </div>
  );
}
