// 0.5 sync-client — test support: after everything has converged, edit on top of the converged state; the edits must win everywhere
import { ZERO, emptyDay, type Day, type Targets } from '../../0.1-data-model';
import { normKey } from '../../0.2-storage-sync';
import type { Rng } from './prng';
import type { Device } from './net';
import { WIPED, type Oracle } from './oracle';
import { DATES, load } from './ops';

const LOW = 0;   // the smallest value as text, so a rev tie would hand the win to the older copy: an edit that wins here is a real win
const BIG = 9999;   // random values stay at or below 9000, so these never collide with one
const targets = (cal: number): Targets => ({ cal, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 });

/** Stage 1: every day gets a meal and a weigh-in, two foods and targets are written, each on a random phone. All of it then syncs. */
/** Two phones holding the same synced state edit the same rows without syncing, in ways whose outcome the rules decide: the phone with more edits
 *  wins a row, a delete outranks any run of edits, a single field cleared stays cleared. Needs the three meals `finaleWrite` made. */
export function finaleDuel(o: Oracle, devices: Device[], meals: string[]) {
  const [p, q] = devices;
  if (!p || !q || meals.length < 3) return;
  const edit = (d: Device, date: string, fn: (day: Day) => Day) => d.store.saveDay(fn(d.store.loadDays().find((x) => x.date === date) ?? emptyDay(date)));
  const setCal = (id: string, cal: number) => (day: Day): Day => ({ ...day, meals: day.meals.map((m) => (m.id === id ? { ...m, cal } : m)) });
  const [a, b, c] = meals as [string, string, string];
  // 1. a row edited twice on one phone and once on another: the twice-edited one wins everywhere (the other edit is not recorded as a survivor)
  edit(p, DATES[0]!, setCal(a, 1)); edit(p, DATES[0]!, setCal(a, 2)); edit(q, DATES[0]!, setCal(a, 4000));
  o.write(`meal:${a}`, BIG, 1); o.write(`meal:${a}`, 1, 2);
  edit(p, DATES[0]!, (d) => ({ ...d, weight: { lb: 100.15, at: '00:00' } })); edit(p, DATES[0]!, (d) => ({ ...d, weight: { lb: 100.25, at: '00:00' } })); edit(q, DATES[0]!, (d) => ({ ...d, weight: { lb: 100.35, at: '00:00' } }));
  o.write(`weight:${DATES[0]}`, 150.05, 100.15); o.write(`weight:${DATES[0]}`, 100.15, 100.25);
  // 2. a delete on one phone against three edits of the same meal on another: the delete wins
  edit(p, DATES[1]!, (d) => ({ ...d, meals: d.meals.filter((m) => m.id !== b), deleted: [...d.deleted, b] }));
  for (const v of [7, 8, 9]) edit(q, DATES[1]!, setCal(b, v));
  o.deleted.add(b);
  // 3. one phone clears the weigh-in of a day, another meanwhile saves the day with it: a cleared field stays cleared
  p.store.clearFields(DATES[2]!, ['weight']);
  o.write(`weight:${DATES[2]}`, 150.05, WIPED);
  edit(p, DATES[2]!, (d) => ({ ...d, meals: d.meals.filter((m) => m.id !== c), deleted: [...d.deleted, c] }));
  o.deleted.add(c);
}

/** After the duel has synced: a phone that still holds the day as it was (before the meal was deleted) saves it with one change; the deleted meal must stay
 *  deleted. The copy still holds the weigh-in that was cleared since: saving it again sets it, which is an edit. */
export function finaleStale(o: Oracle, devices: Device[], stale: Day | undefined) {
  const d = devices[1];
  if (!stale || !d) return;
  const now = d.store.loadDays().find((x) => x.date === stale.date), base = /(\d+)$/.exec(now?.notes ?? '');
  d.store.saveDay({ ...stale, notes: 'saved from an old copy 9998' });
  o.write(`notes:${stale.date}`, d.store.getRow('notes', stale.date, `notes-${stale.date}`)?.rev === 0 ? null : base ? Number(base[1]) : null, 9998);
}

export function finaleWrite(rand: Rng, o: Oracle, devices: Device[], nextId: () => number): string[] {
  o.dropLossy();
  const meals: string[] = [];
  const dev = () => rand.pick(devices)!;
  for (const date of DATES) {
    const d = dev(), day = load(d, date), id = `f${nextId()}`;
    for (const other of devices) if (other !== d && !other.store.loadDays().some((x) => x.date === date)) other.store.saveDay(emptyDay(date));   // meanwhile the others hold an empty record of the day
    d.store.saveDay({ ...day, weight: { lb: 150.05, at: '00:00' }, meals: [...day.meals, { id, rev: 0, at: '12:00', name: id, ...ZERO, cal: BIG, q: 100 }] });
    o.created.add(id);
    meals.push(id);
    o.write(`meal:${id}`, undefined, BIG);
    o.write(`weight:${date}`, day.weight.lb, 150.05);
  }
  for (let i = 0; i < 2; i++) {
    const d = dev(), key = `finalfood${nextId()}`, f = d.store.loadFoods();
    d.store.saveFoods({ foods: [...f.foods, { key, per: 'g', macros: { ...ZERO, cal: BIG }, source: 'label' }], composites: f.composites });
    o.foodsAdded.add(key);
    o.write(`food:${key}`, undefined, BIG);
  }
  const t = dev();
  o.write('targets', t.store.loadTargets()?.cal ?? null, BIG);
  t.store.saveTargets(targets(BIG));
  return meals;
}

/** Stage 2, on the converged state: edit every meal, weigh-in, food and the targets, and wipe one day. All of it must win. */
export function finaleEdit(rand: Rng, o: Oracle, devices: Device[]) {
  const dev = () => rand.pick(devices)!;
  const wipe = rand.pick(DATES)!;
  const w = dev(), cur = w.store.loadDays().find((x) => x.date === wipe) as Day | undefined;
  if (cur) {
    o.wipe(cur);
    w.store.deleteDay(wipe);
  }
  for (const date of DATES.filter((x) => x !== wipe)) {
    const d = dev(), day = d.store.loadDays().find((x) => x.date === date) ?? emptyDay(date);
    for (const m of day.meals) if (m.cal !== LOW) o.write(`meal:${m.id}`, m.cal, LOW);
    d.store.saveDay({ ...day, weight: { lb: 100.05, at: '00:00' }, meals: day.meals.map((m) => ({ ...m, cal: LOW })) });
    o.write(`weight:${date}`, d.store.getRow('weighins', date, `weight-${date}`)?.deleted ? WIPED : day.weight.lb, 100.05);
  }
  for (const food of devices[0]!.store.loadFoods().foods) {
    const d = dev(), cur2 = d.store.loadFoods().foods.find((f) => normKey(f.key) === normKey(food.key));
    if (!cur2 || cur2.macros.cal === LOW) continue;
    d.store.saveFoods({ foods: [{ ...cur2, macros: { ...cur2.macros, cal: LOW } }], composites: [] });
    o.write(`food:${normKey(food.key)}`, cur2.macros.cal, LOW);
  }
  const t = dev();
  o.write('targets', t.store.loadTargets()?.cal ?? null, LOW);
  t.store.saveTargets(targets(LOW));
}
