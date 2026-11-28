// 5.1 integration — the connector's real write path (5.1 tools over the real 0.4 repo), as random operations
import { TOOLS } from '../../src/5-coach/5.1-connector';
import { getRow, type Db } from '../../src/0-core/0.4-sync-server';
import type { Rng } from '../../src/0-core/0.5-sync-client/sim/prng';
import { DATES, type Oracle } from '../../src/0-core/0.5-sync-client/sim/ops';
import type { SimEnv } from '../../src/0-core/0.5-sync-client/sim/simulate';
import type { realServer } from './real-server';

/** What the owner's Claude can do through the connector: log a meal, a weigh-in, a food, a coach item. */
export function connectorOps(rand: Rng, o: Oracle, server: ReturnType<typeof realServer>, nextId: () => number): ReturnType<NonNullable<SimEnv['extra']>> {
  const call = async (name: string, args: Record<string, unknown>, date: string) => {
    try { return (await TOOLS.find((t) => t.name === name)!.run(args, { db: server.db as Db, date, time: '12:00' })) as Record<string, unknown>; }
    catch (e) { if (e instanceof Error && e.name === 'ToolError' || (e as { data?: unknown }).data !== undefined) return null; throw e; }   // a refusal (ToolError) is a normal answer
  };
  const table: Record<string, () => Promise<void>> = {
    cMeal: async () => {
      const foods = ((await getRow(server.db, 'foods', ''))?.value as { foods: { key: string }[] } | undefined)?.foods ?? [];
      const food = rand.pick(foods); if (!food) return;
      const r = await call('log_meal', { text: `100g ${food.key}` }, rand.pick(DATES)!);
      const logged = r?.logged as { id?: string; cal: number } | undefined;
      if (logged?.id) o.meals.set(logged.id, new Set([logged.cal]));
    },
    cWeight: async () => {
      const date = rand.pick(DATES)!, lb = 150 + nextId() / 10;
      if (await call('log_weight', { lb }, date)) (o.weights.get(date) ?? o.weights.set(date, new Set()).get(date)!).add(lb);
    },
    cFood: async () => {
      const key = `cfood${nextId()}`;
      const r = await call('add_food', { food: { key, per: 'g', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label' } }, DATES[0]!);
      if (r) o.foods.set(key, new Set([1]));
    },
    cReview: async () => {
      const id = `r${nextId()}`;
      if (await call('save_item', { kind: 'review', item: { id, title: 'Sleep', status: 'open', summary: '', date: '2030-03-01' } }, DATES[0]!)) o.lists.add(id);
    },
  };
  return { table, names: Object.keys(table) };
}
