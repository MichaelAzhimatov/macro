// 0.5 sync-client — test support: decides whether the end state of a run is acceptable
import { normKey } from '../../0.2-storage-sync';
import type { Store } from '../../0.2-storage-sync';
import { listOk } from './net';
import { WIPED, type Oracle } from './oracle';

/** `view` is the server's data read through a store. Returns what is wrong, empty when nothing is. */
export function judge(view: Store, o: Oracle): string[] {
  const bad: string[] = [...o.violations];
  const days = view.loadDays(), meals = new Map(days.flatMap((d) => d.meals.map((m) => [m.id!, m] as const)));
  const ids = days.flatMap((d) => d.meals.map((m) => m.id));
  if (new Set(ids).size !== ids.length) bad.push('a meal id appears twice');
  const foods = new Map(view.loadFoods().foods.map((f) => [normKey(f.key), f]));
  const lossyMeal = (id: string) => o.lossy.has(`day:${o.mealDate.get(id)}`);
  for (const id of o.created) {
    if (lossyMeal(id)) continue;
    if (o.deleted.has(id)) { if (meals.has(id)) bad.push(`deleted meal ${id} came back`); }
    else if (!meals.has(id)) bad.push(`meal ${id} was lost`);
  }
  for (const key of o.foodsAdded) {
    if (o.lossy.has('foods')) continue;
    if (o.foodsDeleted.has(key)) { if (foods.has(key)) bad.push(`deleted food ${key} came back`); }
    else if (!foods.has(key)) bad.push(`food ${key} was lost`);
  }
  for (const [record] of o.versions) {
    const [kind, key] = record.split(/:(.*)/s);
    if ((kind === 'meal' && lossyMeal(key!)) || (kind === 'weight' && o.lossy.has(`day:${key}`)) || (kind === 'food' && o.lossy.has('foods')) || (kind === 'targets' && o.lossy.has('targets'))) continue;
    let actual: number | null | undefined;
    if (kind === 'meal') { if (o.deleted.has(key!)) continue; actual = meals.get(key!)?.cal; }
    else if (kind === 'weight') actual = days.find((d) => d.date === key)?.weight.lb ?? null;
    else if (kind === 'food') { if (o.foodsDeleted.has(key!)) continue; actual = foods.get(key!)?.macros.cal; }
    else actual = view.loadTargets()?.cal;
    const ok = o.leaves(record);
    if (actual === undefined || !(ok.includes(actual as number) || (actual === null && ok.includes(WIPED)))) bad.push(`${record} is ${actual}; the latest writes were ${ok.join(' or ')}`);
  }
  const review = view.loadList('review', listOk).map((x) => (x as { id: string }).id).sort().join();
  if (review !== [...o.lists].sort().join()) bad.push('coach list differs from what the coach wrote');
  return bad;
}
