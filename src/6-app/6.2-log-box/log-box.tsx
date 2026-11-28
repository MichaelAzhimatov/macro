// 6.2 log-box — "what did you eat?": type a sentence, see the numbers, tap Log it
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';
import { Button, Card, Flag, Label, SourcePill, TextBox } from '../6.0-design';
import { prepareMeal } from './prepare-meal';
import type { Prepared } from './prepare-meal';

interface Props { table: FoodTable; onLog: (meal: Meal) => void; now?: () => Date }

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

export function LogBox({ table, onLog, now = () => new Date() }: Props) {
  const [text, setText] = useState('');
  const result = text ? prepareMeal(text, table, now()) : null;
  return (
    // typing bubbles up here: emptying the box drops the old preview or flag
    <div onInput={(e) => { if (!(e.target as HTMLInputElement).value.trim()) setText(''); }}>
      <TextBox
        placeholder="what did you eat?"
        onSubmit={(t) => { setText(t); return 'meal' in prepareMeal(t, table, now()); }}
      />
      {result && 'unmatched' in result && (
        <Flag>Not in your foods: {result.unmatched.join(', ') || text}</Flag>
      )}
      {result && 'meal' in result && (
        <Preview p={result} onLog={() => { onLog(result.meal); setText(''); }} />
      )}
    </div>
  );
}
