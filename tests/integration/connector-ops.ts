// 5.1 integration — the connector's real write path (5.1 tools over the real 0.4 repo), as random simulation operations
import { TOOLS } from '../../src/5-coach/5.1-connector';
import { allRows, dayView, getRow, type Db } from '../../src/0-core/0.4-sync-server';
import { itemsOfRows, normKey } from '../../src/0-core/0.2-storage-sync';
import { DATES } from '../../src/0-core/0.5-sync-client/sim/ops';
import type { Rng } from '../../src/0-core/0.5-sync-client/sim/prng';
import type { Oracle } from '../../src/0-core/0.5-sync-client/sim/oracle';
import type { SimEnv } from '../../src/0-core/0.5-sync-client/sim/simulate';
import type { realServer } from './real-server';

type Food = { key: string; macros: { cal: number } };
/** What the owner's Claude can do through the connector: log a meal, a weigh-in, add or change a food, a coach item. */
export function connectorOps(rand: Rng, o: Oracle, server: ReturnType<typeof realServer>, nextId: () => number): ReturnType<NonNullable<SimEnv['extra']>> {
  const db = server.db as Db;
  const value = () => o.fresh(() => 1 + rand.int(9000));
  const call = async (name: string, args: Record<string, unknown>, date: string) => {
    try { return (await TOOLS.find((t) => t.name === name)!.run(args, { db, date, time: '12:00' })) as Record<string, unknown>; }
    catch (e) { if ((e as { data?: unknown }).data !== undefined) return null; throw e; }   // a refusal (ToolError) is a normal answer
  };
  const foods = async () => ((await getRow(db, 'foods', ''))?.value as { foods: Food[] } | undefined)?.foods ?? [];
  const macros = (cal: number) => ({ cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
  const table: Record<string, () => Promise<void>> = {
    cMeal: async () => {
      const food = rand.pick(await foods()); if (!food) return;
      const date = rand.pick(DATES)!, r = await call('log_meal', { text: `100g ${food.key}` }, date);
      const logged = r?.logged as { id?: string; cal: number } | undefined;
      if (logged?.id) { o.created.add(logged.id); o.mealDate.set(logged.id, date); o.write(`meal:${logged.id}`, undefined, logged.cal); }
    },
    cWeight: async () => {
      const date = rand.pick(DATES)!, lb = value() / 20 + 100.001;
      const before = (await dayView(db, date)).weight.lb;
      if (await call('log_weight', { lb }, date)) o.write(`weight:${date}`, before, lb);
    },
    cFood: async () => {
      const key = `cfood${nextId()}`, cal = value();
      if (await call('add_food', { food: { key, per: 'g', macros: macros(cal), source: 'label' } }, DATES[0]!)) { o.foodsAdded.add(normKey(key)); o.write(`food:${normKey(key)}`, undefined, cal); }
    },
    cFoodEdit: async () => {
      const food = rand.pick(await foods()); if (!food) return;
      const cal = value();
      if (await call('add_food', { food: { key: food.key.toUpperCase(), per: 'g', macros: macros(cal), source: 'label' } }, DATES[0]!)) o.write(`food:${normKey(food.key)}`, food.macros.cal, cal);
    },
    /** Claude writes a health entry as a row, and edits one the phones may also be editing: the table merges by the one rule. */
    cHealth: async () => {
      const id = `ch${nextId()}`, v = value();
      if (await call('save_item', { kind: 'health', item: { id, kind: 'protocol', title: `p ${v}`, status: 'active', start: '2030-01-01', notes: '' } }, DATES[0]!)) o.write(`own:health:${id}`, undefined, v);
    },
    cHealthEdit: async () => {
      const item = rand.pick(itemsOfRows('health', { health_entries: await allRows(db, 'health_entries') })); if (!item) return;
      const v = value();
      if (await call('save_item', { kind: 'health', item: { ...item, title: `p ${v}` } }, DATES[0]!)) o.write(`own:health:${item.id}`, Number(/(\d+)$/.exec(String(item.title))![1]), v);
    },
    cReview: async () => {
      const id = `r${nextId()}`;
      if (await call('save_item', { kind: 'review', item: { id, title: 'Sleep', status: 'open', summary: '', date: '2030-03-01' } }, DATES[0]!)) o.lists.add(id);
    },
  };
  return { table, names: Object.keys(table) };
}
