// 6.11 routine-editor — the add / edit screen for one routine
import { useState } from 'preact/hooks';
import { searchExercises, type Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { Button, Card, Field, Flag, Heading, Label, Row } from '../6.0-design/index';
import { addRow, blankEditor, fromRoutine, moveRow, removeRow, toRoutine, type EditorError, type EditorForm } from './editor-logic';
import { exerciseLabel } from './plan-view';

export interface EditorProps {
  routine?: Routine;                                   // the routine being edited; none for a new one
  routines: Routine[];                                 // all of them, so a new id is unique
  lib: Library;
  onSave: (routine: Routine) => string | null;         // an error message, or null when saved
  onDelete: (id: string) => void;
  onClose: () => void;
}

const FIELDS = [['sets', 'Sets'], ['reps', 'Reps (10 or 8-12)'], ['load', 'Load (optional)'], ['rest', 'Rest (seconds)']] as const;

function Search({ lib, onPick }: { lib: Library; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <>
      <Field label="Add an exercise" value={q} onInput={setQ} hint="search" />
      {searchExercises(lib, q, 6).map((e) => <Card key={e.id} onTap={() => { onPick(e.id); setQ(''); }}><Row text={e.name} meta={e.equipment} /></Card>)}
    </>
  );
}

export function RoutineEditor({ routine, routines, lib, onSave, onDelete, onClose }: EditorProps) {
  const [f, setF] = useState<EditorForm>(routine ? fromRoutine(routine) : blankEditor());
  const [errors, setErrors] = useState<EditorError[]>([]);
  const [sure, setSure] = useState(false);
  const setRow = (i: number, k: string, v: string) => setF({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const save = () => {
    const r = toRoutine(f, routines, routine?.id);
    const problem = 'errors' in r ? r.errors : (() => { const m = onSave(r.routine); return m ? [{ row: null, text: m }] : []; })();
    if (problem.length) setErrors(problem); else onClose();
  };
  return (
    <div>
      <Heading>{routine ? 'Edit routine' : 'New routine'}</Heading>
      {errors.filter((e) => e.row === null).map((e) => <Flag key={e.text}>{e.text}</Flag>)}
      <Field label="Name" value={f.name} onInput={(v) => setF({ ...f, name: v })} />
      {f.rows.map((r, i) => {
        const l = exerciseLabel(lib, r.exerciseId);
        return (
          <Card key={`${r.exerciseId}-${i}`}>
            <Heading>{l.name}</Heading>
            {!l.known && <Label>not in the library</Label>}
            {errors.filter((e) => e.row === i).map((e) => <Flag key={e.text}>{e.text}</Flag>)}
            {FIELDS.map(([k, label]) => <Field key={k} label={label} value={r[k]} onInput={(v) => setRow(i, k, v)} inputMode="decimal" />)}
            <Button ghost onTap={() => setF(moveRow(f, i, -1))}>Up</Button>
            <Button ghost onTap={() => setF(moveRow(f, i, 1))}>Down</Button>
            <Button ghost onTap={() => setF(removeRow(f, i))}>Remove</Button>
          </Card>
        );
      })}
      <Search lib={lib} onPick={(id) => setF(addRow(f, id))} />
      <Button onTap={save}>Save</Button>
      <Button ghost onTap={onClose}>Cancel</Button>
      {routine && <Button ghost onTap={() => (sure ? (onDelete(routine.id), onClose()) : setSure(true))}>{sure ? 'Really delete?' : 'Delete'}</Button>}
    </div>
  );
}
