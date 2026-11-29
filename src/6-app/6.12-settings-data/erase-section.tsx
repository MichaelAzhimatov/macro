// 6.12 settings-data — "Erase all data on this phone": backup offered first, then a two-step confirm (a button, then typing ERASE)
import { useState } from 'preact/hooks';
import { eraseAll, type Backend } from '../../0-core/0.2-storage-sync/index';
import { Button, Card, Field, Flag, Heading, Label } from '../6.0-design/index';

interface Props { backend: Backend; backup: () => void; reload?: () => void }

export function EraseSection({ backend, backup, reload = () => location.reload() }: Props) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [typed, setTyped] = useState('');
  const erase = () => { eraseAll(backend); reload(); };   // the app starts again from onboarding
  return (
    <Card>
      <Heading>Erase all data on this phone</Heading>
      {step === 0 && <Button ghost onTap={() => setStep(1)}>Erase all data…</Button>}
      {step >= 1 && <div><Label>This removes your log, foods, routines, plan and sync settings from this phone. Sync copies elsewhere are not touched.</Label></div>}
      {step === 1 && <Button onTap={backup}>Download a backup first</Button>}
      {step === 1 && <Button onTap={() => setStep(2)}>Erase everything — this can't be undone</Button>}
      {step === 2 && <Flag>Type ERASE to confirm.</Flag>}
      {step === 2 && <Field label="Type ERASE" value={typed} onInput={setTyped} />}
      {step === 2 && <Button onTap={() => typed.trim() === 'ERASE' && erase()}>Erase now</Button>}
      {step >= 1 && <Button ghost onTap={() => { setStep(0); setTyped(''); }}>Cancel</Button>}
    </Card>
  );
}
