// 6.2 log-box — "what did you eat?": type a sentence, see the numbers, tap Log it
import { useState } from 'preact/hooks';
import type { Meal } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';
import { Button, Card, Flag, Label, SourcePill, TextBox } from '../6.0-design';
import { prepareMeal } from './prepare-meal';

interface Props { table: FoodTable; onLog: (meal: Meal) => void; now?: () => Date }

export function LogBox({ table, onLog, now = () => new Date() }: Props) {
  const [text, setText] = useState('');
  const result = text ? prepareMeal(text, table, now()) : null;
  const log = (meal: Meal) => { onLog(meal); setText(''); };
  return (
    <div>
      <TextBox
        placeholder="what did you eat?"
        onSubmit={(t) => { setText(t); return 'meal' in prepareMeal(t, table, now()); }}
      />
      {result && 'unmatched' in result && (
        <Flag>Not in your foods: {result.unmatched.join(', ') || text}</Flag>
      )}
      {result && 'meal' in result && (
        <Card>
          <b>{result.meal.name}</b>
          <div>
            <Label>
              {result.meal.cal} cal · {result.meal.protein}p · {result.meal.carb}c · {result.meal.fat}f
            </Label>
          </div>
          <div>{result.sources.map(s => <SourcePill key={s.key} source={s.source} />)}</div>
          <Button onTap={() => log(result.meal)}>Log it</Button>
        </Card>
      )}
    </div>
  );
}
