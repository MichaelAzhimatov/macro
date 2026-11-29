// 6.4 workout-page — find an exercise in the library and pick it
import { useState } from 'preact/hooks';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import { Button, Card, Label, Row, TextBox } from '../6.0-design/index';
import { searchRows, type Stars } from './workout-view';

export function AddExercise({ lib, onPick, onCancel, stars }: { lib: Library; onPick: (id: string) => void; onCancel: () => void; stars?: Stars }) {
  const [q, setQ] = useState('');
  const rows = searchRows(lib, q, stars?.ids);
  return (
    <div>
      <TextBox placeholder="search exercises" onSubmit={(t) => { setQ(t); return false; }} />
      {q && rows.length === 0 && <div><Label>No exercise matches “{q}”</Label></div>}
      {rows.map((r) => (
        <div key={r.id}>
          <Card onTap={() => onPick(r.id)}><Row text={r.text} meta={r.meta} /></Card>
          {stars && <Button ghost onTap={() => stars.toggle(r.id)}>{r.fav ? '★ Favourite' : '☆ Favourite'}</Button>}
        </div>
      ))}
      <Button ghost onTap={onCancel}>Cancel</Button>
    </div>
  );
}
