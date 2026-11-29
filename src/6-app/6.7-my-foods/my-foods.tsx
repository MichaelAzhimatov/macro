// 6.7 my-foods — the list of the user's foods: search, tap to edit, add
import { useState } from 'preact/hooks';
import { usdaClient, type UsdaClient } from '../../4-food-data/4.1-usda/4.1.2-client';
import type { Food } from '../../0-core/0.1-data-model';
import { Button, Card, Field, Heading, Label, SourcePill } from '../6.0-design';
import { FoodForm, type FormProps } from './food-form';
import { filterFoods, listLine, type UsdaDraft } from './form-logic';
import { USDA_BASE_URL } from './usda-config';
import { UsdaSearch } from './usda-search';
import { BarcodeLookup } from './barcode-lookup';

type Props = { foods: Food[]; usda?: UsdaClient } & Pick<FormProps, 'onSave' | 'onDelete' | 'prefillKey'>;

export function MyFoods({ foods, onSave, onDelete, prefillKey, usda }: Props) {
  const [client] = useState(() => usda ?? usdaClient({ baseUrl: USDA_BASE_URL }));
  const [draft, setDraft] = useState<UsdaDraft | undefined>();
  const [prefill, setPrefill] = useState(prefillKey);   // only the first form is prefilled
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Food | 'new' | null>(prefillKey ? 'new' : null);
  if (editing) {
    return (
      <FoodForm old={editing === 'new' ? undefined : editing} prefillKey={prefill} draft={draft}
        onSave={onSave} onDelete={onDelete} onClose={() => { setEditing(null); setPrefill(undefined); setDraft(undefined); }} />
    );
  }
  return (
    <div>
      <Heading>My foods</Heading>
      <Field label="Search" value={q} onInput={setQ} />
      <Button onTap={() => setEditing('new')}>+ Add food</Button>
      <UsdaSearch client={client} onUse={(d) => { setDraft(d); setEditing('new'); }} />
      <BarcodeLookup foods={foods} usda={client} onEdit={setEditing} onDraft={(d) => { setDraft(d); setEditing('new'); }} />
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
