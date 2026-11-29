// 0.5 sync-client — test support: decides whether the end state of a run is acceptable
import { normKey } from '../../0.2-storage-sync';
import type { Store } from '../../0.2-storage-sync';
import { listOk } from './net';
import type { Day } from '../../0.1-data-model';
import { WIPED, type Oracle } from './oracle';
import { judgeOwned } from './owned-ops';

const num = (t: string | null | undefined) => { const m = /(\d+(?:\.\d+)?)$/.exec(t ?? ''); return m ? Number(m[1]) : null; };
/** The value of one single field of a day (notes, sleep, session, a body site), or null when it is blank. `key` is the date, and for body `<date>:<site>`. */
function single(days: Day[], kind: string, key: string): number | null {
  const [date, site] = key.split(':'), d = days.find((x) => x.date === date);
  return kind === 'notes' ? num(d?.notes) : kind === 'sleep' ? d?.sleep.hours ?? null : kind === 'session' ? d?.session?.minutes ?? null : d?.body[site!] ?? null;
}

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
  const entries = new Map(days.flatMap((d) => d.training.map((e) => [e.id!, e] as const)));
  const sets = new Map(days.flatMap((d) => d.training.flatMap((e) => e.sets.map((x) => [x[2]!, x[0]] as const))));
  for (const [id] of o.entries) {
    if (lossyMeal(id)) continue;
    if (o.deleted.has(id)) { if (entries.has(id)) bad.push(`deleted entry ${id} came back`); } else if (!entries.has(id)) bad.push(`entry ${id} was lost`);
  }
  for (const [id, entry] of o.sets) {
    if (lossyMeal(id)) continue;
    if (o.deleted.has(id) || o.deleted.has(entry)) { if (sets.has(id)) bad.push(`deleted set ${id} came back`); } else if (!sets.has(id)) bad.push(`set ${id} was lost`);
  }
  for (const key of o.foodsAdded) {
    if (o.lossy.has('foods')) continue;
    if (o.foodsDeleted.has(key)) { if (foods.has(key)) bad.push(`deleted food ${key} came back`); }
    else if (!foods.has(key)) bad.push(`food ${key} was lost`);
  }
  for (const [record] of o.versions) {
    if (record.startsWith('own:')) continue;   // judged by judgeOwned
    const [kind, key] = record.split(/:(.*)/s);
    const dayOfRecord = kind === 'set' ? o.mealDate.get(key!) : kind === 'body' ? key!.split(':')[0] : key;
    if ((kind === 'meal' && lossyMeal(key!)) || (kind !== 'meal' && kind !== 'food' && kind !== 'targets' && o.lossy.has(`day:${dayOfRecord}`)) || (kind === 'food' && o.lossy.has('foods')) || (kind === 'targets' && o.lossy.has('targets'))) continue;
    let actual: number | null | undefined;
    if (kind === 'meal') { if (o.deleted.has(key!)) continue; actual = meals.get(key!)?.cal; }
    else if (kind === 'weight') actual = days.find((d) => d.date === key)?.weight.lb ?? null;
    else if (kind === 'set') { if (o.deleted.has(key!) || o.deleted.has(o.sets.get(key!)!)) continue; actual = sets.get(key!); }
    else if (kind === 'notes' || kind === 'sleep' || kind === 'session' || kind === 'body') actual = single(days, kind, key!);
    else if (kind === 'food') { if (o.foodsDeleted.has(key!)) continue; actual = foods.get(key!)?.macros.cal; }
    else actual = view.loadTargets()?.cal;
    const ok = o.leaves(record);
    if (actual === undefined || !(ok.includes(actual as number) || (actual === null && ok.includes(WIPED)))) bad.push(`${record} is ${actual}; the latest writes were ${ok.join(' or ')}`);
  }
  bad.push(...judgeOwned(view, o));
  const review = view.loadList('review', listOk).map((x) => (x as { id: string }).id).sort().join();
  if (review !== [...o.lists].sort().join()) bad.push('coach list differs from what the coach wrote');
  return bad;
}
