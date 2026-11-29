// 6.6 today-screen — today's meals (delete with a second tap), totals vs targets, and the weigh-in box
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model/index';
import { validWeight, type Snapshot } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label, Meter, Row, Stat, StatGrid, TextBox } from '../6.0-design/index';
import { DayDetail, mealMeta, todayRows } from '../6.10-day-detail/index';
import { copyToToday } from './copy';
import { historyRows } from './history';

interface Props {
  snapshot: Snapshot;
  onBack: () => void;
  onDelete: (index: number, meal: Meal) => boolean;   // false when the meal changed elsewhere
  onWeigh: (lb: number) => void;
  onMyFoods: () => void;
  onTargets: () => void;
  onLog: (meal: Meal) => boolean | void;   // logs a meal (app.logMeal plus the refresh); false when the phone is full
}

export function TodayScreen({ snapshot: s, onBack, onDelete, onWeigh, onMyFoods, onTargets, onLog }: Props) {
  const [sure, setSure] = useState<number | null>(null);   // meal index waiting for its second tap
  const [bad, setBad] = useState(false);
  const [stale, setStale] = useState(false);
  const [open, setOpen] = useState<string | null>(null);   // history day shown in full
  const day = s.days.find((d) => d.date === s.today);
  const meals = day?.meals ?? [];
  const history = historyRows(s.days, s.today, s.targets);
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Log</Heading>
      <div><Button ghost onTap={onMyFoods}>My foods</Button> <Button ghost onTap={onTargets}>Targets</Button></div>
      <StatGrid>
        {todayRows(meals, s.targets).map((r) => (
          <Stat key={r.name} value={String(r.left)} caption={`${r.name} left · of ${r.target}`} over={r.over} />
        ))}
      </StatGrid>
      {stale && <Flag>That meal changed on another device — list refreshed.</Flag>}
      {meals.length === 0 && <div><Label>Nothing logged today</Label></div>}
      {meals.map((m, i) => (
        <Card key={i}>
          <Row text={m.name} meta={mealMeta(m)} />
          <Button ghost onTap={() => (sure === i ? (setSure(null), setStale(!onDelete(i, m))) : setSure(i))}>
            {sure === i ? 'Tap again to delete' : 'Delete'}
          </Button>
        </Card>
      ))}
      <div><Label>{day?.weight.lb != null ? `Weighed ${day.weight.lb} lb at ${day.weight.at ?? '–'}` : 'No weigh-in today'}</Label></div>
      <TextBox placeholder="weight in lb" onSubmit={(t) => {
        const lb = validWeight(t);
        setBad(lb === null);
        if (lb === null) return false;
        onWeigh(lb);
      }} />
      {bad && <Flag>Enter a weight between 50 and 700 lb</Flag>}
      <Heading>History</Heading>
      {history.length === 0 && <div><Label>No earlier days yet</Label></div>}
      {history.map((h) => (
        <Card key={h.date} onTap={() => setOpen(open === h.date ? null : h.date)}>
          <Row text={`${open === h.date ? '▾' : '▸'} ${h.date}`} meta={h.meta} />
          {h.bar && <Meter label="Calories vs target" text={h.bar.text} ratio={h.bar.ratio} state={h.bar.state} />}
          {open === h.date && <DayDetail day={h.day} targets={s.targets} onCopy={(meals) => copyToToday(meals, s.table, new Date(), onLog)} />}
        </Card>
      ))}
    </main>
  );
}
