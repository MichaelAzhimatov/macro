// 6.16 plan-screen — build my plan: a short form with confirmed limits, the options, then "Use this plan"
import { useState } from 'preact/hooks';
import { planOptions, type PlanOption, type PlanResult } from '../../5-coach/5.3-plan-builder/index';
import { HowTo } from '../6.4-workout-page/index';
import { Badge, Block, Button, Card, Choice, Field, Heading, Label, Note, Row } from '../6.0-design/index';
import type { Plan } from './plan-store';
import {
  EQUIPMENT, EXPERIENCE, GOALS, adoptPlan, limitView, optionCards, parseIntake, profileFrom, ready,
  type Answer, type Form, type JointLine, type OptionCard,
} from './plan-view';

type Lib = Parameters<typeof planOptions>[2];
type Save = Parameters<typeof adoptPlan>[1];
export interface BuildPlanProps {
  entries: Parameters<typeof limitView>[0]; today: string; lib: Lib;
  saveRoutine: Save; onUsed: (plan: Plan) => void; onBack: () => void; onHealth: () => void;
}

const KEPT = 'Your earlier routines are still on the Workout page — delete any you no longer need.';

function Limits({ lines, answers, onAnswer, onHealth }: { lines: JointLine[]; answers: Record<string, Answer>; onAnswer: (k: string, a: Answer) => void; onHealth: () => void }) {
  if (!lines.length) return null;
  return (
    <Block>
      <Label>Limits from Health — tap for each</Label>
      {lines.map((l) => (
        <div key={l.key}>
          <Note>{l.text}</Note>
          <Choice options={l.unknown ? ['ignore'] : ['use', 'ignore']} value={answers[l.key] ?? ''} onPick={(a) => onAnswer(l.key, a as Answer)} />
          {l.unknown && <Button ghost onTap={onHealth}>Set it in Health</Button>}
        </div>
      ))}
    </Block>
  );
}

type Open = { why?: boolean; exercises?: boolean };
function OptionView({ c, open, onToggle, onUse }: { c: OptionCard; open: Open; onToggle: (k: keyof Open) => void; onUse: () => void }) {
  return (
    <Block>
      <Card>
        <Heading>{c.title}</Heading>
        <Label>{c.summary}</Label>
        <Note>{c.sets}</Note>
        {c.warnings.map((w) => <div key={w}><Badge text="warning" tone="high" /> <Note>{w}</Note></div>)}
        <Button ghost onTap={() => onToggle('why')}>{open.why ? 'Hide why' : 'Why this plan'}</Button>
        {open.why && [...c.facts, ...c.why].map((f) => <Note key={f}>{f}</Note>)}
        <Button ghost onTap={() => onToggle('exercises')}>{open.exercises ? 'Hide exercises' : 'Exercises'}</Button>
        {open.exercises && c.routines.map((r) => (
          <Block key={r.name}>
            <Label>{`${r.name} · ${r.days}`}</Label>
            {r.rows.map((x, i) => <div key={i}><Row text={x.text} meta={x.meta} />{'note' in x && <Note>{x.note}</Note>}<HowTo id={x.id} /></div>)}
          </Block>
        ))}
      </Card>
      <Button onTap={onUse}>Use this plan</Button>
    </Block>
  );
}

type FormProps = { form: Form; set: (k: keyof Form) => (v: string) => void; limits: ReturnType<typeof limitView>; answers: Record<string, Answer>; onAnswer: (k: string, a: Answer) => void; onShow: () => void; onHealth: () => void };
function IntakeForm({ form, set, limits, answers, onAnswer, onShow, onHealth }: FormProps) {
  return (
    <Block>
      <Label>Goal</Label><Choice options={[...GOALS]} value={form.goal} onPick={set('goal')} />
      <Field label="Days a week" value={form.days} onInput={set('days')} inputMode="numeric" />
      <Field label="Minutes a session" value={form.minutes} onInput={set('minutes')} inputMode="numeric" />
      <Label>Equipment</Label><Choice options={[...EQUIPMENT]} value={form.equipment} onPick={set('equipment')} />
      <Label>Experience</Label><Choice options={[...EXPERIENCE]} value={form.experience} onPick={set('experience')} />
      <Limits lines={limits.lines} answers={answers} onAnswer={onAnswer} onHealth={onHealth} />
      {ready(limits.lines, answers) ? <Button onTap={onShow}>Show my options</Button> : <Note>Tap an answer for each limit to see your options.</Note>}
    </Block>
  );
}

export function BuildPlanScreen({ entries, today, lib, saveRoutine, onUsed, onBack, onHealth }: BuildPlanProps) {
  const [form, setForm] = useState<Form>({ goal: 'fitness', days: '3', minutes: '45', equipment: 'gym', experience: 'some' });
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<PlanResult | null>(null);
  const [open, setOpen] = useState<Record<string, Open>>({});
  const [error, setError] = useState('');
  const [used, setUsed] = useState<string | null>(null);
  const limits = limitView(entries, today);
  const set = (k: keyof Form) => (v: string) => setForm({ ...form, [k]: v });
  const show = () => {
    const p = parseIntake(form);
    if (!p.intake) return setError(p.error!);
    setError(''); setResult(planOptions(p.intake, profileFrom(p.intake, limits.lines, answers), lib));
  };
  const use = (o: PlanOption) => {
    const r = adoptPlan(o, saveRoutine, new Date().toISOString(), parseIntake(form).intake?.experience);
    if (!r.plan) return setError(r.error!);
    setError(''); setUsed(o.title); onUsed(r.plan);
  };
  const view = result && optionCards(result, lib);
  return (
    <main>
      <Button ghost onTap={result && !used ? () => setResult(null) : onBack}>← Back</Button>
      <Heading>Build my plan</Heading>
      {error && <Note>{error}</Note>}
      {limits.doctor ? <Note>{limits.doctor}</Note> : used ? (
        <Block><Note>{`Using ${used}. Its routines are on the Workout page.`}</Note><Note>{KEPT}</Note></Block>
      ) : view ? (
        <>
          {view.message && <Note>{view.message}</Note>}
          {view.cards.map((c) => (
            <OptionView key={c.id} c={c} open={open[c.id] ?? {}} onToggle={(k) => setOpen({ ...open, [c.id]: { ...open[c.id], [k]: !open[c.id]?.[k] } })}
              onUse={() => use(result!.options.find((o) => o.id === c.id)!)} />
          ))}
        </>
      ) : (
        <IntakeForm form={form} set={set} limits={limits} answers={answers} onAnswer={(k, a) => setAnswers({ ...answers, [k]: a })} onShow={show} onHealth={onHealth} />
      )}
    </main>
  );
}
