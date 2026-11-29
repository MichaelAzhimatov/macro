// 6.15 health-screen — add an injury, illness or protocol; an injury asks which joint, with a suggestion from its words to confirm
import { useState } from 'preact/hooks';
import type { Joint } from '../../2-training/2.1-exercise-library/index';
import type { App } from '../6.5-app-state/index';
import { Button, Choice, Field, Flag, Note } from '../6.0-design/index';
import { blankEntry, entryFromForm, JOINTS, jointSuggestion } from './health-view';

const KINDS = ['injury', 'illness', 'protocol'] as const;

export function EntryForm({ today, app, onChange }: { today: string; app: App; onChange: () => void }) {
  const [adding, setAdding] = useState(false);   // the form opens in place; Add or Cancel closes it
  const [f, setF] = useState(blankEntry(today));
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v } as typeof f);
  const guess = f.kind === 'injury' && !f.joint ? jointSuggestion(f.title, f.notes, today) : [];
  const add = () => {
    const r = app.health.addHealth(entryFromForm(f));
    setError(r.error ?? '');
    if (!r.error) { setF(blankEntry(today)); setAdding(false); onChange(); }
  };
  if (!adding) return <Button ghost onTap={() => setAdding(true)}>+ Add entry</Button>;
  return (
    <div>
      <Choice options={[...KINDS]} value={f.kind} onPick={(k) => setF({ ...f, kind: k as typeof f.kind, joint: '' })} />
      <Field label="What" value={f.title} onInput={set('title')} hint="e.g. Sore knee, Cold, Creatine" />
      <Field label="From" value={f.start} onInput={set('start')} hint="YYYY-MM-DD" />
      <Field label="Notes" value={f.notes} onInput={set('notes')} hint="optional" />
      {f.kind === 'injury' && (
        <div>
          <Note>Which joint? It limits the lifts the app will plan.</Note>
          <Choice options={['none', ...JOINTS]} value={f.joint || 'none'} onPick={(j) => setF({ ...f, joint: j === 'none' ? '' : (j as Joint) })} />
          {guess.length > 0 && (
            <div>
              <Note>Looks like: {guess.join(', ')}. Confirm?</Note>
              <Button ghost onTap={() => setF({ ...f, joint: guess[0]! })}>Yes, {guess[0]}</Button>
            </div>
          )}
        </div>
      )}
      {error && <Flag>{error}</Flag>}
      <Button onTap={add}>Save</Button>
      <Button ghost onTap={() => { setAdding(false); setError(''); }}>Cancel</Button>
    </div>
  );
}
