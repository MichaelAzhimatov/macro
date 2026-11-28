// 6.7 my-foods — "Search USDA": find a product, tap Use this to open the add-food form prefilled
import { useRef, useState } from 'preact/hooks';
import { Button, Card, Field, Flag, Label } from '../6.0-design';
import type { UsdaClient, UsdaRow } from '../../4-food-data/4.1-usda/4.1.2-client';
import { fromUsda, usdaLine, type UsdaDraft } from './form-logic';

type State = { rows: UsdaRow[]; message: string; busy: boolean };
const IDLE: State = { rows: [], message: '', busy: false };

export function UsdaSearch({ client, onUse }: { client: UsdaClient; onUse: (draft: UsdaDraft) => void }) {
  const [q, setQ] = useState('');
  const [s, setS] = useState<State>(IDLE);
  const latest = useRef(0);   // a slow earlier search must not overwrite a newer one
  const run = async () => {
    const mine = ++latest.current;
    setS({ ...IDLE, busy: true });
    const r = await client.search(q);
    if (mine !== latest.current) return;
    if (!r.ok) setS({ ...IDLE, message: r.message });
    else setS(r.value.length ? { ...IDLE, rows: r.value } : { ...IDLE, message: `Nothing found for "${q.trim()}".` });
  };
  return (
    <div>
      <Field label="Look up in USDA" value={q} onInput={setQ} hint="brand and name, e.g. chobani greek" />
      <Button onTap={run}>{s.busy ? 'Searching…' : 'Search USDA'}</Button>
      {s.message && <Flag>{s.message}</Flag>}
      {s.rows.map((r) => (
        <Card key={r.fdc_id}>
          <b>{r.name}</b>{r.brand ? <> <Label>{r.brand}</Label></> : null}
          <div><Label>{usdaLine(r)}</Label></div>
          <Button onTap={() => onUse(fromUsda(r))}>Use this</Button>
        </Card>
      ))}
    </div>
  );
}
