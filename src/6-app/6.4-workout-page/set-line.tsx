// 6.4 workout-page — one set on one line: tap a number to change it, tap the tick to complete the set
import { useState } from 'preact/hooks';
import type { SessionSet } from '../../2-training/2.3-live-session/index';
import { Button, Field, Label } from '../6.0-design/index';
import { setLine } from './workout-view';

interface Props { n: number; set: SessionSet; bodyweight: boolean; onChange: (v: { weight?: number; reps?: number }) => void; onDone: () => void }   // onDone toggles the tick

export function SetLine({ n, set, bodyweight, onChange, onDone }: Props) {
  const [editing, setEditing] = useState<'weight' | 'reps' | null>(null);
  const edit = (k: 'weight' | 'reps') => (text: string) => {
    const v = Number(text);
    if (text.trim() !== '' && Number.isFinite(v) && v >= 0) onChange({ [k]: v });
  };
  return (
    <div>
      <Label>{setLine(set, n, bodyweight)}</Label>
      {editing
        ? <Field label={editing === 'weight' ? (bodyweight ? 'added load (lb)' : 'weight (lb)') : 'reps'} value={String(set[editing])} inputMode="decimal"
            onInput={edit(editing)} />
        : (
          <div>
            <Button ghost onTap={() => setEditing('weight')}>{bodyweight ? (set.weight ? `+${set.weight} lb` : '+ load') : `${set.weight} lb`}</Button>
            <Button ghost onTap={() => setEditing('reps')}>× {set.reps}</Button>
          </div>
        )}
      {editing && <Button ghost onTap={() => setEditing(null)}>OK</Button>}
      {!editing && <Button ghost={set.done} onTap={onDone}>{set.done ? '✓ Done (tap to undo)' : '✓ Set done'}</Button>}
    </div>
  );
}
