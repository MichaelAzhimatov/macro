// 6.1 app entry — mounts the two-page shell
import { render } from 'preact';
import { useState } from 'preact/hooks';
import type { Meal } from './0-core/0.1-data-model';
import { COMPOSITES, FOODS, makeTable } from './1-nutrition/1.2-food-table';
import './6-app/6.0-design/tokens.css';
import { Card, Heading } from './6-app/6.0-design';
import { LogBox } from './6-app/6.2-log-box';
import { TwoPages } from './6-app/6.1-two-page-swipe';

const table = makeTable(FOODS, COMPOSITES);   // placeholder until storage is wired

function Home() {
  const [meals, setMeals] = useState<Meal[]>([]);   // placeholder until storage is wired
  return (
    <>
      <LogBox table={table} onLog={(m) => setMeals([...meals, m])} />
      {meals.map((m, i) => <Card key={i}>{m.at} · {m.name} · {m.cal} cal</Card>)}
    </>
  );
}

render(<TwoPages home={<Home />} workout={<Heading>Workout</Heading>} />, document.getElementById('app')!);
