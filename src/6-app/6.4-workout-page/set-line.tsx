// 6.4 workout-page — one set on ONE line: Set 1 · weight · reps · tick. Tap a number to change it; tap the tick to toggle.
import { useState } from 'preact/hooks';
import { validRpe } from '../../0-core/0.1-data-model/index';
import { plateText, type SessionSet } from '../../2-training/2.3-live-session/index';
import { Button, Field, Label, Note } from '../6.0-design/index';
import { setLine } from './workout-view';

interface Props { n: number; onType: () => void; onRpe: (rpe: number | undefined) => void; plates?: boolean; label?: string; hint?: string | null; set: SessionSet; bodyweight: boolean; onChange: (v: { weight?: number; reps?: number }) => void; onDone: () => void }   // onDone toggles the tick

export function SetLine({ n, onType, onRpe, plates, label, hint, set, bodyweight, onChange, onDone }: Props) {
  const [editing, setEditing] = useState<'weight' | 'reps' | 'rpe' | null>(null);
  const edit = (k: 'weight' | 'reps') => (text: string) => {
    const v = Number(text);
    if (text.trim() !== '' && Number.isFinite(v) && v >= 0) onChange({ [k]: v });
  };
  const open = (k: 'weight' | 'reps' | 'rpe') => setEditing(editing === k ? null : k);
  const editRpe = (text: string) => { if (text.trim() === '') onRpe(undefined); else if (validRpe(Number(text))) onRpe(Number(text)); };   // anything else is ignored
  return (
    <div>
      <div class="setrow" aria-label={setLine(set, n, bodyweight)}>
        <Button ghost onTap={onType}>{label ?? `Set ${n + 1}`}</Button>   {/* tap to change the type: Set, Warm-up, Drop, Failure */}
        <Button ghost onTap={() => open('weight')}>{bodyweight ? (set.weight ? `+${set.weight} lb` : '+ load') : `${set.weight} lb`}</Button>
        <Button ghost onTap={() => open('reps')}>× {set.reps}</Button>
        <Button ghost onTap={() => open('rpe')}>{set.rpe ? `RPE ${set.rpe}` : 'RPE'}</Button>
        <Button ghost={!set.done} onTap={onDone}>✓</Button>
      </div>
      {editing && (   // only while editing, and only under this row
        <>
        <Field label={editing === 'weight' ? (bodyweight ? 'added load (lb)' : 'weight (lb)') : editing === 'rpe' ? 'RPE (5 to 10, in halves; empty clears)' : 'reps'}
          value={editing === 'rpe' ? String(set.rpe ?? '') : String(set[editing])} inputMode="decimal" onInput={editing === 'rpe' ? editRpe : edit(editing)} />
        {editing === 'weight' && plates && <Note>{plateText(set.weight)}</Note>}
        </>
      )}
      {hint && <Note>{hint}</Note>}
    </div>
  );
}
