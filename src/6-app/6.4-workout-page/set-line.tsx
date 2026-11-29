// 6.4 workout-page — one set on ONE line: Set 1 · weight · reps · tick. Tap a number to change it; tap the tick to toggle.
import { useState } from 'preact/hooks';
import { plateText, type SessionSet } from '../../2-training/2.3-live-session/index';
import { Button, Field, Label, Note } from '../6.0-design/index';
import { setLine } from './workout-view';

interface Props { n: number; plates?: boolean; label?: string; hint?: string | null; set: SessionSet; bodyweight: boolean; onChange: (v: { weight?: number; reps?: number }) => void; onDone: () => void }   // onDone toggles the tick

export function SetLine({ n, plates, label, hint, set, bodyweight, onChange, onDone }: Props) {
  const [editing, setEditing] = useState<'weight' | 'reps' | null>(null);
  const edit = (k: 'weight' | 'reps') => (text: string) => {
    const v = Number(text);
    if (text.trim() !== '' && Number.isFinite(v) && v >= 0) onChange({ [k]: v });
  };
  const open = (k: 'weight' | 'reps') => setEditing(editing === k ? null : k);
  return (
    <div>
      <div class="setrow" aria-label={setLine(set, n, bodyweight)}>
        <Label>{label ?? `Set ${n + 1}`}</Label>
        <Button ghost onTap={() => open('weight')}>{bodyweight ? (set.weight ? `+${set.weight} lb` : '+ load') : `${set.weight} lb`}</Button>
        <Button ghost onTap={() => open('reps')}>× {set.reps}</Button>
        <Button ghost={!set.done} onTap={onDone}>✓</Button>
      </div>
      {editing && (   // only while editing, and only under this row
        <>
        <Field label={editing === 'weight' ? (bodyweight ? 'added load (lb)' : 'weight (lb)') : 'reps'}
          value={String(set[editing])} inputMode="decimal" onInput={edit(editing)} />
        {editing === 'weight' && plates && <Note>{plateText(set.weight)}</Note>}
        </>
      )}
      {hint && <Note>{hint}</Note>}
    </div>
  );
}
