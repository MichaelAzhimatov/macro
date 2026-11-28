// 6.7 my-foods — the list of the user's foods: search, tap to edit, add
import { useState } from 'preact/hooks';
import type { Food } from '../../0-core/0.1-data-model';
import { Button, Card, Field, Heading, Label, SourcePill } from '../6.0-design';
import { FoodForm, type FormProps } from './food-form';
import { filterFoods, listLine } from './form-logic';

type Props = { foods: Food[] } & Pick<FormProps, 'onSave' | 'onDelete' | 'prefillKey'>;

export function MyFoods({ foods, onSave, onDelete, prefillKey }: Props) {
  const [prefill, setPrefill] = useState(prefillKey);   // only the first form is prefilled
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Food | 'new' | null>(prefillKey ? 'new' : null);
  if (editing) {
    return (
      <FoodForm old={editing === 'new' ? undefined : editing} prefillKey={prefill}
        onSave={onSave} onDelete={onDelete} onClose={() => { setEditing(null); setPrefill(undefined); }} />
    );
  }
  return (
    <div>
      <Heading>My foods</Heading>
      <Field label="Search" value={q} onInput={setQ} />
      <Button onTap={() => setEditing('new')}>+ Add food</Button>
      {filterFoods(foods, q).map((f) => (
        <Card key={f.key} onTap={() => setEditing(f)}>
          <b>{f.key}</b> <SourcePill source={f.source} />
          <div><Label>{listLine(f)}</Label></div>
          {f.aliases?.length ? <div><Label>also: {f.aliases.join(', ')}</Label></div> : null}
        </Card>
      ))}
    </div>
  );
}
