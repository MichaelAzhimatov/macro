// 6.17 food-coach — the Food plan screen: today's plan from the user's own foods, and the weekly check-in
import { useMemo, useState } from 'preact/hooks';
import type { Meal, Targets } from '../../0-core/0.1-data-model/index';
import { dayPlan } from '../../5-coach/5.5-day-plan/index';
import { estimateExpenditure, weeklyAdjustment } from '../../5-coach/5.7-adaptive-targets/index';
import { Block, Button, Card, Choice, Field, Flag, Heading, Label, Note, Row } from '../6.0-design/index';
import { prepareMeal } from '../6.2-log-box/index';
import type { Snapshot } from '../6.5-app-state/index';
import { checkInView, planView } from './food-view';
import { parseList, type FoodPrefs } from './prefs-store';

export interface FoodScreenProps {
  snapshot: Snapshot; prefs: FoodPrefs; onPrefs: (p: FoodPrefs) => void;
  onLog: (meal: Meal) => boolean | void; onApply: (t: Targets) => void; onTargets: () => void; onBack: () => void;
}
const TABS = ["Today's plan", 'Weekly check-in'];
/** Meals logged from the plan while the app is open, by day: a second tap never logs twice. Undo is on the Log screen. */
const loggedThisSession = new Map<string, Set<string>>();

function PrefsForm({ prefs, onPrefs }: { prefs: FoodPrefs; onPrefs: (p: FoodPrefs) => void }) {
  const [allergies, setAllergies] = useState(prefs.allergies.join(', '));
  const [avoid, setAvoid] = useState(prefs.avoid.join(', '));
  return (
    <Block>
      <Label>Meals a day</Label>
      <Choice options={['3', '4', '5']} value={String(prefs.meals)} onPick={(m) => onPrefs({ ...prefs, meals: +m as FoodPrefs['meals'] })} />
      <Field label="Allergies (matched by food name only — check labels)" value={allergies} onInput={setAllergies} hint="e.g. peanuts, shellfish" />
      <Field label="Foods to avoid" value={avoid} onInput={setAvoid} hint="e.g. tuna" />
      <Button ghost onTap={() => onPrefs({ ...prefs, allergies: parseList(allergies), avoid: parseList(avoid) })}>Save preferences</Button>
    </Block>
  );
}

function TodayPlan({ snapshot: s, prefs, onLog }: Pick<FoodScreenProps, 'snapshot' | 'prefs' | 'onLog'>) {
  const [error, setError] = useState('');
  const [, setTick] = useState(0);
  const logged = loggedThisSession.get(s.today) ?? new Set<string>();
  const profile = s.profile ? { sex: s.profile.sex, ageYears: s.profile.ageYears } : undefined;
  const plan = useMemo(() => dayPlan(s.targets, s.table, { meals: prefs.meals, allergies: prefs.allergies, avoid: prefs.avoid, ...(profile && { profile }) }),
    [s.targets, s.table, prefs, s.profile]);   // the search takes a few hundred ms: once per change, not per tap
  const v = planView(plan, s.targets, logged);
  const log = (text: string) => {
    const p = prepareMeal(text, s.table, new Date());
    if (!('meal' in p)) return setError(`Couldn't log "${text}": ${p.unmatched.join(', ')} not priced.`);
    if (onLog(p.meal) === false) return setError('Not saved — the phone is full.');
    loggedThisSession.set(s.today, new Set([...logged, text])); setError(''); setTick((n) => n + 1);
  };
  return (
    <Block>
      {error && <Flag>{error}</Flag>}
      {v.fullDay && <Note>{v.fullDay}</Note>}
      {v.allergyNote && <Note>{v.allergyNote}</Note>}
      {v.message && <Note>{v.message}</Note>}
      {v.meals.map((m) => (
        <Card key={m.title}>
          <Heading>{m.title}</Heading>
          <Label>{m.meta}</Label>
          {m.lines.map((l) => <Row key={l.text} text={l.text} meta={l.meta} />)}
          {m.logged ? <Label>Logged ✓</Label> : <Button ghost onTap={() => log(m.logText)}>Log this meal</Button>}
        </Card>
      ))}
      {v.totals.length > 0 && <Card><Heading>The day</Heading>{v.totals.map((r) => <Row key={r.text} text={r.text} meta={r.meta} />)}</Card>}
      {[...v.misses, ...v.skipped, ...v.notes].map((x) => <Note key={x}>{x}</Note>)}
    </Block>
  );
}

function CheckIn({ snapshot: s, prefs, onPrefs, onApply, onTargets }: Omit<FoodScreenProps, 'onLog' | 'onBack'>) {
  const e = estimateExpenditure(s.days, s.today);
  const v = checkInView(e, s.profile ? weeklyAdjustment(e, s.targets, s.profile) : null, s.targets, prefs.lastCheckIn, s.today);
  const done = () => onPrefs({ ...prefs, lastCheckIn: s.today });
  return (
    <Block>
      {v.lines.map((l) => <Note key={l}>{l}</Note>)}
      {!s.profile && <Button ghost onTap={onTargets}>Set up my profile</Button>}
      {v.rows.length > 0 && <Card>{v.rows.map((r) => <Row key={r.text} text={r.text} meta={r.meta} />)}</Card>}
      {v.canApply && <Button onTap={() => { onApply(v.next!); done(); }}>Apply new targets</Button>}
      {v.due && s.profile && e.kcal !== null && <Button ghost onTap={done}>Keep my targets</Button>}
    </Block>
  );
}

export function FoodScreen(props: FoodScreenProps) {
  const [tab, setTab] = useState(TABS[0]!);
  return (
    <main>
      <Button ghost onTap={props.onBack}>← Back</Button>
      <Heading>Food plan</Heading>
      <Choice options={TABS} value={tab} onPick={setTab} />
      {tab === TABS[0] ? (
        <>
          <PrefsForm prefs={props.prefs} onPrefs={props.onPrefs} />
          <TodayPlan snapshot={props.snapshot} prefs={props.prefs} onLog={props.onLog} />
        </>
      ) : <CheckIn snapshot={props.snapshot} prefs={props.prefs} onPrefs={props.onPrefs} onApply={props.onApply} onTargets={props.onTargets} />}
    </main>
  );
}
