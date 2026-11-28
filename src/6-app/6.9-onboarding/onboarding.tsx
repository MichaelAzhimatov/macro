// 6.9 onboarding — first meeting: your numbers in, starting targets out, every step explained
import { useState } from 'preact/hooks';
import type { Targets } from '../../0-core/0.1-data-model';
import type { Intake } from '../../5-coach/5.2-intake';
import { Button, Choice, Field, Flag, Heading, Label, StatGrid, Stat } from '../6.0-design';
import { ACTIVITY, blankForm, calculate, fromIntake, setUnit, type Calculated, type OnboardForm } from './onboard-logic';

interface Props { onSave: (targets: Targets, intake: Intake) => void; initial?: Intake }
type Setter = <K extends keyof OnboardForm>(k: K) => (v: OnboardForm[K]) => void;

const Explain = ({ lines }: { lines?: string[] }) => <>{lines?.map((l, i) => <Label key={i}>{l}</Label>)}</>;

function Result({ r, onSave, onEdit }: { r: Extract<Calculated, { targets: Targets }>; onSave: () => void; onEdit: () => void }) {
  const t = r.targets;
  return (
    <div>
      <Heading>Your starting targets</Heading>
      <StatGrid>
        <Stat value={String(t.cal)} caption="calories" />
        <Stat value={`${t.protein} g`} caption="protein" />
        <Stat value={`${t.carb} g`} caption="carbs" />
        <Stat value={`${t.fat} g`} caption="fat" />
        <Stat value={`${t.sugarMax} g`} caption="sugar max" />
        <Stat value={`${t.fiberMin} g`} caption="fiber min" />
      </StatGrid>
      <Explain lines={r.explain} />
      <Button onTap={onSave}>Use these targets</Button>
      <Button ghost onTap={onEdit}>Edit</Button>
    </div>
  );
}

function Form({ f, set, pick }: { f: OnboardForm; set: Setter; pick: (w: 'wUnit' | 'hUnit', u: string) => void }) {
  const str = (k: keyof OnboardForm) => (v: string) => set(k)(v as never);
  return (
    <>
      <Field label={`Weight (${f.wUnit})`} value={f.weight} onInput={str('weight')} inputMode="decimal" />
      <Choice options={['lb', 'kg']} value={f.wUnit} onPick={(u) => pick('wUnit', u)} />
      {f.hUnit === 'cm'
        ? <Field label="Height (cm)" value={f.cm} onInput={str('cm')} inputMode="decimal" />
        : <><Field label="Height (ft)" value={f.ft} onInput={str('ft')} inputMode="decimal" />
            <Field label="Height (in)" value={f.inch} onInput={str('inch')} inputMode="decimal" /></>}
      <Choice options={['ft+in', 'cm']} value={f.hUnit} onPick={(u) => pick('hUnit', u)} />
      <Field label="Age" value={f.age} onInput={str('age')} inputMode="decimal" />
      <Choice options={['male', 'female']} value={f.sex} onPick={str('sex')} />
      <Choice options={Object.keys(ACTIVITY)} value={f.activity} onPick={str('activity')} />
      <Label>{ACTIVITY[f.activity]}</Label>
      <Choice options={['lose', 'maintain', 'gain']} value={f.goal} onPick={str('goal')} />
      {f.goal !== 'maintain' && <Field label={`Rate (${f.wUnit} per week)`} value={f.rate} onInput={str('rate')} hint="optional" inputMode="decimal" />}
    </>
  );
}

export function Onboarding({ onSave, initial }: Props) {
  const [f, setF] = useState<OnboardForm>(initial ? fromIntake(initial) : blankForm());
  const [r, setR] = useState<Calculated | null>(null);
  const set: Setter = (k) => (v) => { setF({ ...f, [k]: v }); setR(null); };
  const pick = (w: 'wUnit' | 'hUnit', u: string) => { setF(setUnit(f, w, u as never)); setR(null); };
  if (r && 'targets' in r) return <Result r={r} onSave={() => onSave(r.targets, r.intake)} onEdit={() => setR(null)} />;
  return (
    <div>
      <Heading>About you</Heading>
      {r?.errors.map((e) => <Flag key={e}>{e}</Flag>)}
      <Explain lines={r?.explain} />
      <Form f={f} set={set} pick={pick} />
      <Button onTap={() => setR(calculate(f))}>Calculate</Button>
    </div>
  );
}
