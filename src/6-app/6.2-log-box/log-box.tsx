// 6.2 log-box — "what did you eat?": type a sentence, see the numbers, tap Log it
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';
import { Button, Card, Flag, Label, SourcePill, TextBox } from '../6.0-design';
import { prepareMeal } from './prepare-meal';
import type { Prepared } from './prepare-meal';

/** `onLog` returns false when the meal could not be saved (the phone is full): the text and preview stay so nothing typed is lost, and `error` is shown. */
interface Props { table: FoodTable; onLog: (meal: Meal) => void | boolean; error?: string | null; now?: () => Date; onAddFood?: (key: string) => void; frequent?: string[] }

function Preview({ p, onLog }: { p: Prepared; onLog: () => void }) {
  const { meal, sources, unknown } = p;
  return (
    <Card>
      <b>{meal.name}</b>
      <div>
        <Label>{meal.cal} cal · {meal.protein}p · {meal.carb}c · {meal.fat}f</Label>
      </div>
      <div>
        {sources.map((s, i) => (
          <span key={`${s.key}-${i}`}><Label>{s.key}</Label> <SourcePill source={s.source} /> </span>
        ))}
      </div>
      {unknown.length > 0 && <Flag>Not recognised: {unknown.join(', ')}</Flag>}
      <Button ghost={unknown.length > 0} onTap={onLog}>{unknown.length ? 'Log anyway' : 'Log it'}</Button>
    </Card>
  );
}

export function LogBox({ table, onLog, error, now = () => new Date(), onAddFood, frequent = [] }: Props) {
  const [text, setText] = useState('');
  const [fill, setFill] = useState({ text: '', n: 0 });   // a chip tapped: put its text in the box (not logged), so grams can be edited
  const result = text ? prepareMeal(text, table, now()) : null;
  return (
    // typing bubbles up here: any edit drops the old preview or flag
    <div onInput={() => setText('')}>
      <TextBox key={fill.n} initial={fill.text}
        placeholder="what did you eat?"
        onSubmit={(t) => { setText(t); return 'meal' in prepareMeal(t, table, now()); }}
      />
      {frequent.length > 0 && <div>{frequent.map((f) => <Button key={f} ghost onTap={() => { setText(''); setFill({ text: f, n: fill.n + 1 }); }}>{f}</Button>)}</div>}
      {result && 'unmatched' in result && (
        <>
          <Flag>Not in your foods: {result.unmatched.join(', ') || text}</Flag>
          {onAddFood && result.unmatched.map((k) => <Button key={k} ghost onTap={() => onAddFood(k)}>Add “{k}” to My foods</Button>)}
        </>
      )}
      {result && 'meal' in result && (
        <Preview p={result} onLog={() => { if (onLog(result.meal) !== false) setText(''); }} />
      )}
      {error && <Flag>{error}</Flag>}
    </div>
  );
}
