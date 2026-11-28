// 0.5 sync-client — the connector's real write path (5.1 tools) against phones that sync through the real 0.4 handler
import { describe, it, expect } from 'vitest';
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { realServer } from './sim/servers';
import { BASE, TOKEN } from './sim/fake-server';
import { TOOLS } from '../../5-coach/5.1-connector';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day } from '../0.1-data-model';

const DATE = '2030-03-01';
function setup() {
  const server = realServer();
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const r = await server.handle(init.method ?? 'GET', url, new Headers(init.headers), init.body as string | undefined);
    return new Response(JSON.stringify(r.json), { status: r.status });
  }) as unknown as typeof globalThis.fetch;
  const phone = () => { const store = localStore(memoryBackend()); return { store, client: syncClient({ baseUrl: BASE, token: TOKEN, store, fetch, now: () => new Date('2030-03-05T00:00:00Z') }) }; };
  const tool = (name: string, args: Record<string, unknown>) => TOOLS.find((t) => t.name === name)!.run(args, { db: server.db!, date: DATE, time: '12:00' });
  return { server, phone, tool };
}
const food = (cal: number) => ({ key: 'rice', per: 'g' as const, macros: { ...ZERO, cal }, source: 'label' as const });

describe('what Claude writes through the connector reaches the phone, and wins when it is the later change', () => {
  it('a weigh-in the connector logs replaces an older one on the phone', async () => {
    const { phone, tool } = setup();
    const p = phone();
    p.store.saveDay({ ...emptyDay(DATE), weight: { lb: 170, at: null } });
    await p.client.sync();
    await tool('log_weight', { lb: 168 });
    await p.client.sync();
    expect(p.store.loadDays()[0]!.weight.lb).toBe(168);
  });
  it('a food the connector edits replaces the phone\'s older version', async () => {
    const { phone, tool } = setup();
    const p = phone();
    for (const cal of [1, 2, 3]) p.store.saveFoods({ foods: [food(cal)], composites: [] });   // three edits: rev 2
    await p.client.sync();
    await tool('add_food', { food: food(9) });
    await p.client.sync();
    expect(p.store.loadFoods().foods.find((f) => f.key === 'rice')!.macros.cal).toBe(9);
  });
  it('a meal the connector logs has an id and is not lost when the phone saves the same day', async () => {
    const { phone, tool, server } = setup();
    const p = phone();
    await tool('add_food', { food: food(1) });
    await p.client.sync();
    p.store.saveDay({ ...emptyDay(DATE), notes: 'phone' });
    await tool('log_meal', { text: '100g rice' });
    await p.client.sync();
    const meals = p.store.loadDays()[0]!.meals;
    expect(meals).toHaveLength(1);
    expect(typeof meals[0]!.id).toBe('string');
    expect(((await server.rows()).get(`day:${DATE}`)!.body as Day).meals.map((m) => m.id)).toEqual([meals[0]!.id]);
  });
});
