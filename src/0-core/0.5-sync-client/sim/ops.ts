// 0.5 sync-client — test support: random things a user does to days and targets, and what each leaves in the oracle
import { emptyDay, ZERO } from '../../0.1-data-model';
import type { Day, Meal } from '../../0.1-data-model';
import type { Rng } from './prng';
import type { Device } from './net';
import { WIPED, type Oracle } from './oracle';

export const DATES = ['2030-03-01', '2030-03-02', '2030-03-03'];
export const OLD_DATE = '2029-01-05';                    // further back than a phone pulls
export interface OpCtx { rand: Rng; o: Oracle; nextId: () => number }
export type Op = (dev: Device) => void | Promise<void>;

export const load = (dev: Device, date: string): Day => dev.store.loadDays().find((d) => d.date === date) ?? emptyDay(date);
export const liveMeals = (dev: Device) => dev.store.loadDays().flatMap((d) => d.meals.map((m) => ({ date: d.date, m })));
/** HH:MM from the device's own (skewed) clock. */
const clock = (dev: Device) => { const d = new Date(Date.parse('2030-03-01T12:00:00Z') + dev.skewMs); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

export function dayOps({ rand, o, nextId }: OpCtx): Record<string, Op> {
  const value = () => o.fresh(() => 1 + rand.int(9000));   // any size: later edits are often lower than earlier ones
  const add = (dev: Device, date: string, m: Meal) => {
    const day = load(dev, date);
    dev.store.saveDay({ ...day, meals: [...day.meals, m] });
    o.created.add(m.id!);
    o.mealDate.set(m.id!, date);
    o.write(`meal:${m.id}`, undefined, m.cal);
  };
  const newMeal = (dev: Device, cal: number): Meal => ({ id: `m${nextId()}`, rev: 0, at: clock(dev), name: `meal ${nextId()}`, ...ZERO, cal, q: 100 });
  return {
    log: (dev) => add(dev, rand.pick(DATES)!, newMeal(dev, value())),
    logOld: (dev) => add(dev, OLD_DATE, newMeal(dev, value())),
    identical: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      add(dev, src.date, { ...src.m, id: `m${nextId()}`, rev: 0 });
    },
    delete: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      const day = load(dev, src.date);
      dev.store.saveDay({ ...day, meals: day.meals.filter((m) => m.id !== src.m.id), deleted: [...day.deleted, src.m.id!] });
      o.deleted.add(src.m.id!);
    },
    edit: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      const day = load(dev, src.date), cal = value();
      dev.store.saveDay({ ...day, meals: day.meals.map((m) => (m.id === src.m.id ? { ...m, cal } : m)) });
      o.write(`meal:${src.m.id}`, src.m.cal, cal);
    },
    weigh: (dev) => {
      const date = rand.pick(DATES)!, lb = value() / 20 + 100.001, day = load(dev, date);
      dev.store.saveDay({ ...day, weight: { lb, at: clock(dev) } });
      o.write(`weight:${date}`, day.weight.lb, lb);
    },
    wipeDay: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date);
      for (const m of day.meals) o.deleted.add(m.id!);
      if (day.weight.lb !== null) o.write(`weight:${date}`, day.weight.lb, WIPED);
      dev.store.deleteDay(date);
    },
    targets: (dev) => {
      const t = dev.store.loadTargets(), cal = value();
      dev.store.saveTargets({ cal, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 });
      o.write('targets', t?.cal ?? null, cal);
    },
  };
}
