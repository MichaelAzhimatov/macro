// 6.1 app entry — mounts the two-page shell
import { render } from 'preact';
import { useState } from 'preact/hooks';
import type { Meal } from './0-core/0.1-data-model';
import { makeTable } from './1-nutrition/1.2-food-table';
import './6-app/6.0-design/tokens.css';
import { Card, Heading } from './6-app/6.0-design';
import { LogBox } from './6-app/6.2-log-box';
import { TwoPages } from './6-app/6.1-two-page-swipe';

// placeholder until storage is wired
const m = (cal: number, protein: number, carb: number, fat: number) => ({ cal, protein, carb, fat, sugar: 0, fiber: 0 });
const table = makeTable([
  { key: 'oats', per: 'g', macros: m(3.8, 0.13, 0.66, 0.07), source: 'reference' },
  { key: 'milk', per: 'g', macros: m(0.5, 0.03, 0.05, 0.02), source: 'reference' },
  { key: 'banana', per: 'unit', macros: m(105, 1.3, 27, 0.4), source: 'label' },
  { key: 'egg', per: 'unit', macros: m(72, 6.3, 0.4, 4.8), source: 'label' },
], []);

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
