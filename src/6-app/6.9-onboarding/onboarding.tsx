// 6.9 onboarding — first meeting: your numbers in, starting targets out, every step explained
import { useState } from 'preact/hooks';
import type { Targets } from '../../0-core/0.1-data-model';
import type { Intake } from '../../5-coach/5.2-intake';
import { Button, Choice, Field, Flag, Heading, Label, StatGrid, Stat } from '../6.0-design';
import { ACTIVITY, blankForm, calculate, fromIntake, type Calculated, type OnboardForm } from './onboard-logic';

interface Props { onSave: (targets: Targets, intake: Intake) => void; initial?: Intake }

export function Onboarding({ onSave, initial }: Props) {
  const [f, setF] = useState<OnboardForm>(initial ? fromIntake(initial) : blankForm());
  const [r, setR] = useState<Calculated | null>(null);
  const set = <K extends keyof OnboardForm>(k: K) => (v: OnboardForm[K]) => { setF({ ...f, [k]: v }); setR(null); };
  const str = (k: keyof OnboardForm) => (v: string) => set(k)(v as never);
  if (r && 'targets' in r) {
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
        {r.explain.map((line, i) => <Label key={i}>{line}</Label>)}
        <Button onTap={() => onSave(t, r.intake)}>Use these targets</Button>
        <Button ghost onTap={() => setR(null)}>Edit</Button>
      </div>
    );
  }
  return (
    <div>
      <Heading>About you</Heading>
      {r && r.errors.map((e) => <Flag key={e}>{e}</Flag>)}
      <Field label={`Weight (${f.wUnit})`} value={f.weight} onInput={str('weight')} inputMode="decimal" />
      <Choice options={['lb', 'kg']} value={f.wUnit} onPick={str('wUnit')} />
      {f.hUnit === 'cm'
        ? <Field label="Height (cm)" value={f.cm} onInput={str('cm')} inputMode="decimal" />
        : <><Field label="Height (ft)" value={f.ft} onInput={str('ft')} inputMode="decimal" />
            <Field label="Height (in)" value={f.inch} onInput={str('inch')} inputMode="decimal" /></>}
      <Choice options={['ft+in', 'cm']} value={f.hUnit} onPick={str('hUnit')} />
      <Field label="Age" value={f.age} onInput={str('age')} inputMode="decimal" />
      <Choice options={['male', 'female']} value={f.sex} onPick={str('sex')} />
      <Choice options={Object.keys(ACTIVITY)} value={f.activity} onPick={str('activity')} />
      <Label>{ACTIVITY[f.activity]}</Label>
      <Choice options={['lose', 'maintain', 'gain']} value={f.goal} onPick={str('goal')} />
      {f.goal !== 'maintain' && <Field label={`Rate (${f.wUnit} per week)`} value={f.rate} onInput={str('rate')} hint="optional" inputMode="decimal" />}
      <Button onTap={() => setR(calculate(f))}>Calculate</Button>
    </div>
  );
}
