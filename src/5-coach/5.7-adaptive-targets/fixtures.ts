// 5.7 adaptive-targets — made-up logs for tests: N days ending on a date, with calories and weigh-ins per day
import { emptyDay, type Day } from '../../0-core/0.1-data-model';

const DAY = 86_400_000;
export const dateBack = (today: string, back: number) => new Date(Date.parse(today + 'T00:00:00Z') - back * DAY).toISOString().slice(0, 10);

/** Day i = 0 is the oldest. `cal(i)` null = nothing logged; `lb(i)` null = no weigh-in. */
export function log(today: string, n: number, cal: (i: number) => number | null, lb: (i: number) => number | null): Day[] {
  return Array.from({ length: n }, (_, i) => {
    const d = emptyDay(dateBack(today, n - 1 - i));
    const c = cal(i), w = lb(i);
    if (c !== null) d.meals = [{ at: '12:00', name: 'made-up meal', q: 100, cal: c, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }];
    if (w !== null) d.weight = { lb: w, at: '07:00' };
    return d;
  });
}
