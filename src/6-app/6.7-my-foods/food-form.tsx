// 6.7 my-foods — the add / edit form for one food
import { useState } from 'preact/hooks';
import type { Food, Provenance } from '../../0-core/0.1-data-model';
import { Button, Choice, Field, Flag, Heading, Label } from '../6.0-design';
import { setUnitG, switchBasis, unitGHint } from './form-basis';
import { blankForm, fromFood, sourceOptions, toFood, type FormValues, type UsdaDraft } from './form-logic';

export interface FormProps {
  old?: Food;                 // the food being edited; none for a new one
  prefillKey?: string;        // e.g. "honey" from "Not in your foods: honey"
  draft?: UsdaDraft;          // a USDA search result to start from
  onSave: (food: Food, oldKey?: string) => string | null;   // an error message, or null when saved
  onDelete: (key: string) => void;
  onClose: () => void;
}

const FIELDS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const;
const BASIS = { 'per 100 g': 'g', 'per item': 'unit' } as const;

export function FoodForm({ old, prefillKey, draft, onSave, onDelete, onClose }: FormProps) {
  const [v, setV] = useState<FormValues>(old ? fromFood(old) : draft ? draft.values : blankForm(prefillKey));
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const [notice, setNotice] = useState('');   // what a basis or grams change did to the numbers
  const set = (k: keyof FormValues) => (x: string) => setV({ ...v, [k]: x, base: undefined } as FormValues);   // a hand edit is the new base
  const save = () => {
    const r = toFood(v, old, draft?.origin);
    const problem = 'error' in r ? r.error : onSave(r.food, old?.key);
    if (problem) setError(problem); else onClose();
  };
  const basis = v.per === 'g' ? 'per 100 g' : 'per item';
  return (
    <div>
      <Heading>{old ? 'Edit food' : 'Add food'}</Heading>
      {error && <Flag>{error}</Flag>}
      {draft && <div><Label>{draft.banner ?? `From USDA FDC #${draft.origin.fdc_id}, per 100 g.`}</Label></div>}
      {draft?.missing.length ? <Flag>{draft.origin.from ?? 'USDA'} didn't report: {draft.missing.join(', ')}. Fill {draft.missing.length === 1 ? 'it' : 'them'} in from the label, or {draft.missing.length === 1 ? 'it counts' : 'they count'} as 0.</Flag> : null}
      <Field label="Name" value={v.key} onInput={set('key')} />
      <Field label="Also called" value={v.aliases} onInput={set('aliases')} hint="comma-separated" />
      <Choice options={Object.keys(BASIS)} value={basis} onPick={(o) => {
        const r = switchBasis(v, BASIS[o as keyof typeof BASIS]);
        if ('error' in r) setError(r.error); else { setV(r.values); setNotice(r.notice); setError(''); }
      }} />
      {notice && <Flag>{notice}</Flag>}
      {FIELDS.map((f) => <Field key={f} label={`${f} (${basis})`} value={v[f]} onInput={set(f)} inputMode="decimal" />)}
      <Field label="Grams in one item" value={v.unitG} hint="optional: lets you switch basis and counts vitamins" inputMode="decimal"
        onInput={(x) => { const r = setUnitG(v, x); setV(r.values); setNotice(r.notice); }} />
      {unitGHint(v) && <div><Label>{unitGHint(v)}</Label></div>}
      {v.per === 'g' && <Field label="Grams when named alone" value={v.bare} onInput={set('bare')} hint="optional" inputMode="decimal" />}
      <Choice options={draft ? (draft.origin.fdc_id ? ['usda', 'label'] : ['label']) : sourceOptions(old)} value={v.source} onPick={(o) => setV({ ...v, source: o as Provenance })} />
      <Button onTap={save}>Save</Button>
      <Button ghost onTap={onClose}>Cancel</Button>
      {old && <Button ghost onTap={() => (sure ? (onDelete(old.key), onClose()) : setSure(true))}>{sure ? 'Really delete?' : 'Delete'}</Button>}
    </div>
  );
}
