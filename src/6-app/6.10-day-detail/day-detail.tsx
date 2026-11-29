// 6.10 day-detail — one day in full: readout, macros, weight, sleep, meals, training, measurements, notes
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Day, Meal, Targets } from '../../0-core/0.1-data-model/index';
import { Block, Button, HeadRow, Label, Meter, Note, Split, Stat, StatGrid, Table } from '../6.0-design/index';
import { dayView } from './day-view';
import type { Section } from './sections';

const Titled = ({ title, note, children }: { title: string; note?: string; children?: ComponentChildren }) => (
  <Block><HeadRow><Label>{title}</Label>{note ? <Note>{note}</Note> : null}</HeadRow>{children}</Block>
);
const Sec = ({ s }: { s: Section }) => (
  <Titled title={s.title} note={s.note}>{s.rows.length ? <Table head={s.head} rows={s.rows} foot={s.foot} numeric={s.numeric} scroll={s.scroll} /> : null}</Titled>
);

/** `onCopy` (Log history only): copies the given meals to today and returns the line to show. `today`: this day's date when it is today (shows the pace line). Taps are kept from reaching a card around this. */
export function DayDetail({ day, targets, onCopy, today }: { day: Day; targets: Targets; onCopy?: (meals: Meal[]) => string; today?: string }) {
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState('');
  const run = (meals: Meal[]) => { setSaid(onCopy!(meals)); setSure(false); };
  const v = dayView(day, targets, today), m = v.macros;
  if (v.empty) return <Label>Nothing recorded this day</Label>;
  const stop = (e: Event) => e.stopPropagation();
  return (
    <div>
      <Titled title="Readout"><StatGrid>{v.readout.map((r) => <Stat key={r.caption} {...r} />)}</StatGrid></Titled>
      {m && (
        <Titled title="Macros" note={m.note}>
          {m.split && <Split {...m.split} />}
          <Table head={['Macro', 'Amount', '% cal', 'Target', 'Bar']} numeric={[1, 2, 3]} scroll
            rows={m.rows.map((r) => [...r.cells, <Meter label="" text={r.text} ratio={r.ratio} state={r.state} />])} />
          {m.pace && <Note>{m.pace}</Note>}
          <Note>{m.footnote}</Note>
        </Titled>
      )}
      {v.sections.map((s) => <Sec key={s.title} s={s} />)}
      {onCopy && day.meals.length > 0 && (
        <div onClick={stop}>
          {day.meals.map((meal, i) => <Button key={i} ghost onTap={() => run([meal])}>Log again today · {meal.at ?? `meal ${i + 1}`}</Button>)}
          {sure
            ? <><Label>Copy {day.meals.length} {day.meals.length === 1 ? 'meal' : 'meals'} to today?</Label> <Button onTap={() => run(day.meals)}>Yes, copy</Button> <Button ghost onTap={() => setSure(false)}>Cancel</Button></>
            : <Button ghost onTap={() => setSure(true)}>Copy this day to today</Button>}
          {said && <div><Label>{said}</Label></div>}
        </div>
      )}
      {v.notes && <Titled title="Notes"><div>{v.notes}</div></Titled>}
    </div>
  );
}
