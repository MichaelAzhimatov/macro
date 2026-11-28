// 6.12 settings-data — import an old food table (.js): pick, preview, save what the food table accepts
import { useState } from 'preact/hooks';
import type { Composite, Food } from '../../0-core/0.1-data-model/index';
import { importLegacyFoods } from '../../0-core/0.3-import-export/index';
import type { App } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label } from '../6.0-design/index';
import { FilePicker } from './file-pick';
import { previewFoods } from './preview';

type Parsed = { foods: Food[]; composites: Composite[]; errors: string[] };

export function ImportFoods({ app, onChange }: { app: App; onChange: () => void }) {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [result, setResult] = useState<string[]>([]);
  const read = (text: string) => {
    setResult([]);
    try { setParsed(importLegacyFoods(text)); } catch (e) { setParsed({ foods: [], composites: [], errors: [`Could not read the file: ${(e as Error).message}`] }); }
  };
  const p = parsed && previewFoods(parsed);
  return (
    <Card>
      <Heading>Import food table</Heading>
      <FilePicker label="Choose the .js food table" accept=".js,text/javascript" onText={read} />
      {result.map((r) => <Flag key={r}>{r}</Flag>)}
      {p && (
        <>
          <div><Label>In the file: {p.foods} foods · {p.composites} standard meals</Label></div>
          {p.warnings.map((w) => <Flag key={w}>{w}</Flag>)}
          <Button onTap={() => {
            const r = app.importFoods(parsed.foods, parsed.composites);
            setResult([`Saved ${r.saved} foods.`, ...r.dropped.map((d) => `Not saved: ${d}`)]);
            setParsed(null);
            onChange();
          }}>Import</Button>
          <Button ghost onTap={() => setParsed(null)}>Cancel</Button>
        </>
      )}
    </Card>
  );
}
