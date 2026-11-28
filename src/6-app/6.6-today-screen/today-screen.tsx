// 6.6 today-screen — today's meals (delete with a second tap), totals vs targets, and the weigh-in box
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model/index';
import { validWeight, type Snapshot } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label, Row, Stat, StatGrid, TextBox } from '../6.0-design/index';
import { mealMeta, todayRows } from './today-logic';

interface Props {
  snapshot: Snapshot;
  onBack: () => void;
  onDelete: (index: number, meal: Meal) => boolean;   // false when the meal changed elsewhere
  onWeigh: (lb: number) => void;
}

export function TodayScreen({ snapshot: s, onBack, onDelete, onWeigh }: Props) {
  const [sure, setSure] = useState<number | null>(null);   // meal index waiting for its second tap
  const [bad, setBad] = useState(false);
  const [stale, setStale] = useState(false);
  const day = s.days.find((d) => d.date === s.today);
  const meals = day?.meals ?? [];
  return (
    <main>
      <Button ghost onTap={onBack}>← Home</Button>
      <Heading>Today</Heading>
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
    </main>
  );
}
