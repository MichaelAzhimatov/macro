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
export function finaleWrite(rand: Rng, o: Oracle, devices: Device[], nextId: () => number) {
  o.dropLossy();
  const dev = () => rand.pick(devices)!;
  for (const date of DATES) {
    const d = dev(), day = load(d, date), id = `f${nextId()}`;
    for (const other of devices) if (other !== d && !other.store.loadDays().some((x) => x.date === date)) other.store.saveDay(emptyDay(date));   // meanwhile the others hold an empty record of the day
    d.store.saveDay({ ...day, weight: { lb: 150.05, at: '00:00' }, meals: [...day.meals, { id, rev: 0, at: '12:00', name: id, ...ZERO, cal: BIG, q: 100 }] });
    o.created.add(id);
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
}

/** Stage 2, on the converged state: edit every meal, weigh-in, food and the targets, and wipe one day. All of it must win. */
export function finaleEdit(rand: Rng, o: Oracle, devices: Device[]) {
  const dev = () => rand.pick(devices)!;
  const wipe = rand.pick(DATES)!;
  const w = dev(), cur = w.store.loadDays().find((x) => x.date === wipe) as Day | undefined;
  if (cur) {
    for (const m of cur.meals) o.deleted.add(m.id!);
    if (cur.weight.lb !== null) o.write(`weight:${wipe}`, cur.weight.lb, WIPED);
    w.store.deleteDay(wipe);
  }
  for (const date of DATES.filter((x) => x !== wipe)) {
    const d = dev(), day = d.store.loadDays().find((x) => x.date === date) ?? emptyDay(date);
    for (const m of day.meals) if (m.cal !== LOW) o.write(`meal:${m.id}`, m.cal, LOW);
    d.store.saveDay({ ...day, weight: { lb: 0.5, at: '00:00' }, meals: day.meals.map((m) => ({ ...m, cal: LOW })) });
    o.write(`weight:${date}`, day.weight.lb, 0.5);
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
