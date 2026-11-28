// 6.6 today-screen — today's meals (delete with a second tap), totals vs targets, and the weigh-in box
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model/index';
import { validWeight, type Snapshot } from '../6.5-app-state/index';
import { Button, Card, Flag, Heading, Label, Stat, TextBox } from '../6.0-design/index';
import { mealLine, todayRows } from './today-logic';

interface Props {
  snapshot: Snapshot;
  onBack: () => void;
  onDelete: (index: number, meal: Meal) => void;
  onWeigh: (lb: number) => void;
}

export function TodayScreen({ snapshot: s, onBack, onDelete, onWeigh }: Props) {
  const [sure, setSure] = useState<number | null>(null);   // meal index waiting for its second tap
  const [bad, setBad] = useState(false);
  const day = s.days.find((d) => d.date === s.today);
  const meals = day?.meals ?? [];
  return (
    <main>
      <Button ghost onTap={onBack}>← Home</Button>
      <Heading>Today</Heading>
      {todayRows(meals, s.targets).map((r) => (
        <Stat key={r.name} value={String(r.eaten)} caption={`${r.name} · of ${r.target} · ${r.left} left`} over={r.over} />
      ))}
      {meals.length === 0 && <Label>Nothing logged today</Label>}
      {meals.map((m, i) => (
        <Card key={i}>
          <Label>{mealLine(m)}</Label>
          <Button ghost onTap={() => (sure === i ? (setSure(null), onDelete(i, m)) : setSure(i))}>
            {sure === i ? 'Tap again to delete' : 'Delete'}
          </Button>
        </Card>
      ))}
      <Label>{day?.weight.lb != null ? `Weighed ${day.weight.lb} lb at ${day.weight.at ?? '–'}` : 'No weigh-in today'}</Label>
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
