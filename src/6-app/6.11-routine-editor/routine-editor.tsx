// 6.11 routine-editor — the add / edit screen for one routine
import { useEffect, useState } from 'preact/hooks';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { Button, Card, Field, Flag, Heading, Label, Row } from '../6.0-design/index';
import { addRow, blankEditor, exerciseMatches, fromRoutine, insertRow, moveRow, removeRow, toRoutine, type EditorError, type EditorForm, type EditorRow, type RoutineDraft } from './editor-logic';
import { exerciseLabel } from './plan-view';

export interface EditorProps {
  routine?: Routine;                                   // the routine being edited; none for a new one
  lib: Library;
  /** Save it; `error` says why not, `dropped` lists saved routines that could not be read, `id` is the routine saved. */
  onSave: (routine: RoutineDraft) => { error: string | null; dropped: string[]; id?: string };
  onDelete: (id: string) => void;
  onClose: (savedId?: string) => void;                 // with an id: go to that routine; without: back to the cover
}

const FIELDS = [['sets', 'Sets', 'numeric'], ['reps', 'Reps', 'text'], ['load', 'Load', 'decimal'], ['rest', 'Rest (s)', 'numeric']] as const;

function Search({ lib, onPick }: { lib: Library; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <>
      {exerciseMatches(lib, q).map((e) => <Card key={e.id} onTap={() => { onPick(e.id); setQ(''); }}><Row text={e.name} meta={e.equipment} /></Card>)}
      <Field label="Add an exercise" value={q} onInput={setQ} hint="search" />
    </>
  );
}

export function RoutineEditor({ routine, lib, onSave, onDelete, onClose }: EditorProps) {
  const [f, setF] = useState<EditorForm>(routine ? fromRoutine(routine) : blankEditor());
  const [errors, setErrors] = useState<EditorError[]>([]);
  const [sure, setSure] = useState(false);
  const [saved, setSaved] = useState<{ id?: string; dropped: number } | null>(null);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  const [removed, setRemoved] = useState<{ row: EditorRow; at: number } | null>(null);   // the last removed row, for Undo
  const edit = (next: EditorForm) => { setF(next); setErrors([]); setRemoved(null); };   // any edit clears the old errors and the Undo
  const setRow = (key: string, k: string, v: string) => edit({ ...f, rows: f.rows.map((r) => (r.key === key ? { ...r, [k]: v } : r)) });
  const save = () => {
    const r = toRoutine(f, routine?.id);
    if ('errors' in r) return setErrors(r.errors);
    const res = onSave(r.routine);
    if (res.error) setErrors([{ row: null, text: res.error }]);
    else if (res.dropped.length) setSaved({ id: res.id, dropped: res.dropped.length });
    else onClose(res.id);
  };
  if (saved) {
    return (
      <div>
        <Heading>Saved</Heading>
        <Flag>{saved.dropped} saved routine{saved.dropped === 1 ? '' : 's'} couldn't be read — a copy was kept.</Flag>
        <Button onTap={() => onClose(saved.id)}>Done</Button>
      </div>
    );
  }
  return (
    <div onClick={(e) => { if (!(e.target as HTMLElement).closest('[data-del]')) setSure(false); }}>
      <Button ghost onTap={() => onClose(routine?.id)}>← Back</Button>
      <Heading>{routine ? 'Edit routine' : 'New routine'}</Heading>
      {errors.filter((e) => e.row === null).map((e) => <Flag key={e.text}>{e.text}</Flag>)}
      <Field label="Name" value={f.name} onInput={(v) => edit({ ...f, name: v })} />
      {f.rows.map((r, i) => {
        const l = exerciseLabel(lib, r.exerciseId);
        return (
          <Card key={r.key}>
            <Heading>{l.name}</Heading>
            {!l.known && <Label>not in the library</Label>}
            {errors.filter((e) => e.key === r.key).map((e) => <Flag key={e.text}>{e.text}</Flag>)}
            <div class="fields4">
              {FIELDS.map(([k, label, mode]) => <Field key={k} label={label} value={r[k]} onInput={(v) => setRow(r.key, k, v)} inputMode={mode} />)}
            </div>
            <Button ghost onTap={() => edit(moveRow(f, i, -1))}>Up</Button>
            <Button ghost onTap={() => edit(moveRow(f, i, 1))}>Down</Button>
            <Button ghost onTap={() => { edit(removeRow(f, i)); setRemoved({ row: r, at: i }); }}>Remove</Button>
          </Card>
        );
      })}
      {removed && (
        <Button ghost onTap={() => { setF(insertRow(f, removed.row, removed.at)); setRemoved(null); }}>
          Removed {exerciseLabel(lib, removed.row.exerciseId).name} · Undo
        </Button>
      )}
      <Search lib={lib} onPick={(id) => edit(addRow(f, id))} />
      <Button onTap={save}>Save</Button>
      {routine && <div data-del><Button ghost onTap={() => (sure ? (onDelete(routine.id), onClose()) : setSure(true))}>{sure ? 'Really delete?' : 'Delete'}</Button></div>}
    </div>
  );
}
