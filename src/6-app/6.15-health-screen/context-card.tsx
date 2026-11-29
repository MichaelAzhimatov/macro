// 6.15 health-screen — the two things food cannot tell: where you live (sun) and whether you eat animal products
import { useState } from 'preact/hooks';
import type { HealthContext } from '../../1-nutrition/1.8-nutrient-gaps/index';
import type { App } from '../6.5-app-state/index';
import { Button, Card, Choice, Field, Flag, Heading } from '../6.0-design/index';
import { contextFromForm } from './health-view';

export function ContextCard({ context, app, onChange }: { context: HealthContext; app: App; onChange: () => void }) {
  const [lat, setLat] = useState(context.latitude === undefined ? '' : String(context.latitude));
  const [vegan, setVegan] = useState(!!context.vegan);
  const [error, setError] = useState('');
  const save = () => {
    const r = contextFromForm(lat, vegan);
    const problem = 'error' in r ? r.error : app.health.saveContext(r.context).error;
    setError(problem ?? '');
    if (!problem) onChange();
  };
  return (
    <Card>
      <Heading>About you</Heading>
      <Field label="Latitude" value={lat} onInput={setLat} hint="optional, e.g. 47 (north) or -33 (south)" inputMode="decimal" />
      <Choice options={['I eat animal products', 'I eat no animal products']} value={vegan ? 'I eat no animal products' : 'I eat animal products'} onPick={(o) => setVegan(o === 'I eat no animal products')} />
      {error && <Flag>{error}</Flag>}
      <Button onTap={save}>Save</Button>
    </Card>
  );
}
