// 6.10 day-detail — one day in full: meals, totals vs targets, training, weight, body, sleep, notes
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Day, Meal, Targets } from '../../0-core/0.1-data-model/index';
import { Button, Label, Row, Stat, StatGrid } from '../6.0-design/index';
import { dayView } from './day-view';

const Block = ({ title, show, children }: { title: string; show: boolean; children: ComponentChildren }) =>
  show ? <section><Label>{title}</Label>{children}</section> : null;

/** `onCopy` (Log history only): copies the given meals to today and returns the line to show. Taps are kept from reaching a card around this. */
export function DayDetail({ day, targets, onCopy }: { day: Day; targets: Targets; onCopy?: (meals: Meal[]) => string }) {
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState('');
  const run = (meals: Meal[]) => { setSaid(onCopy!(meals)); setSure(false); };
  const v = dayView(day, targets);
  const none = !v.weight && !v.meals.length && !v.training.length && !v.body.length && !v.sleep && !v.notes && !v.session;
  return (
    <div>
      {none && <Label>Nothing recorded this day</Label>}
      <Block title="Meals" show={v.meals.length > 0}>
        {v.meals.map((m, i) => (
          <div key={i}>
            <Row text={m.text} meta={m.meta} />
            {onCopy && <div onClick={(e) => e.stopPropagation()}><Button ghost onTap={() => run([day.meals[i]!])}>Log again today</Button></div>}
          </div>
        ))}
        {onCopy && day.meals.length > 0 && (
          <div onClick={(e) => e.stopPropagation()}>
            {sure
              ? <><Label>Copy {day.meals.length} {day.meals.length === 1 ? 'meal' : 'meals'} to today?</Label> <Button onTap={() => run(day.meals)}>Yes, copy</Button> <Button ghost onTap={() => setSure(false)}>Cancel</Button></>
              : <Button ghost onTap={() => setSure(true)}>Copy this day to today</Button>}
            {said && <div><Label>{said}</Label></div>}
          </div>
        )}
      </Block>
      <Block title="Totals" show={v.totals.length > 0}>
        <StatGrid>{v.totals.map((r) => <Stat key={r.name} value={String(r.eaten)} caption={`${r.name} · of ${r.target}`} over={r.over} />)}</StatGrid>
      </Block>
      <Block title={v.session ?? 'Training'} show={v.training.length > 0 || !!v.session}>
        {v.training.map((e, i) => <Row key={i} text={e.text} meta={e.meta} />)}
      </Block>
      <Block title="Weight" show={!!v.weight}><div>{v.weight}</div></Block>
      <Block title="Body" show={v.body.length > 0}>{v.body.map((b) => <Row key={b.text} text={b.text} meta={b.meta} />)}</Block>
      <Block title="Sleep" show={!!v.sleep}><div>{v.sleep}</div></Block>
      <Block title="Notes" show={!!v.notes}><div>{v.notes}</div></Block>
    </div>
  );
}
