// 0.5 sync-client — test support: seeded multi-device simulation; returns what went wrong (empty = sync is sound)
import { localStore, memoryBackend } from '../../0.2-storage-sync';
import type { Store } from '../../0.2-storage-sync';
import { importJson } from '../../0.3-import-export';
import { fakeServer, realServer, type SimServer } from './servers';
import { connectorOps } from './connector';
import { listOk, network } from './net';
import { rng } from './prng';
import { operations, oracle, type Oracle } from './ops';

const canon = (s: Store) => JSON.stringify({ days: s.loadDays(), foods: s.loadFoods(), targets: s.loadTargets(), review: s.loadList('review', listOk) });

/** The server's rows read through a fresh store, so they are compared in the same normalised form as the phones. */
function serverView(rows: Map<string, { body: unknown }>): Store {
  const s = localStore(memoryBackend());
  const into = s as unknown as { absorbDay?: (d: unknown) => void; absorbFoods?: (f: unknown) => void };
  for (const [k, r] of rows) {
    if (k.startsWith('day:')) { const d = importJson(JSON.stringify([r.body])).days[0]!; (into.absorbDay ?? s.saveDay)(d as never); }
    if (k === 'foods') (into.absorbFoods ?? s.saveFoods)(r.body as never);
    if (k.startsWith('list:')) s.saveList(k.slice(5), r.body as unknown[], listOk);
  }
  return s;
}

function judge(s: Store, o: Oracle): string[] {
  const bad: string[] = [];
  const days = s.loadDays(), meals = new Map(days.flatMap((d) => d.meals.map((m) => [m.id!, m] as const)));
  const names = days.flatMap((d) => d.meals.map((m) => m.id));
  if (new Set(names).size !== names.length) bad.push('a meal id appears twice');
  for (const [id, cals] of o.meals) {
    const m = meals.get(id);
    if (o.deleted.has(id)) { if (m) bad.push(`deleted meal ${id} came back`); }
    else if (!m) bad.push(`meal ${id} was lost`);
    else if (!cals.has(m.cal)) bad.push(`meal ${id} has cal ${m.cal}, never written`);
  }
  for (const [date, lbs] of o.weights) {
    const lb = days.find((d) => d.date === date)?.weight.lb ?? null;
    if (lb === null ? !o.wipedDays.has(date) : !lbs.has(lb)) bad.push(`weight on ${date} is ${lb}`);
  }
  const foods = new Map(s.loadFoods().foods.map((f) => [f.key, f]));
  for (const [key, cals] of o.foods) {
    const f = foods.get(key);
    if (o.foodsDeleted.has(key)) { if (f) bad.push(`deleted food ${key} came back`); }
    else if (!f) bad.push(`food ${key} was lost`);
    else if (!cals.has(f.macros.cal)) bad.push(`food ${key} has cal ${f.macros.cal}, never written`);
  }
  const review = s.loadList('review', listOk).map((x) => (x as { id: string }).id).sort().join();
  if (review !== [...o.lists].sort().join()) bad.push('coach list differs from what the coach wrote');
  return bad;
}

/** `server`: my model of 0.4 ('fake'), the same without the header checks ('lax'), or the real 0.4 handler and the real 5.1 write path ('real'). */
export type Mode = 'fake' | 'lax' | 'real';

export async function simulate(seed: number, steps = 300, mode: Mode = 'fake'): Promise<string[]> {
  const rand = rng(seed), server: SimServer = mode === 'real' ? realServer() : fakeServer(mode === 'fake'), o = oracle();
  const net = network(server, rand);
  const base = Date.parse('2030-03-05T00:00:00Z');
  for (const n of mode === 'real' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']) net.addDevice(n, base);
  let id = 0;
  const ops = operations(rand, o, server, () => ++id);
  const conn = mode === 'real' ? connectorOps(rand, o, server, () => ++id) : null;
  const names = conn ? [...ops.names.filter((n) => n !== 'coach'), ...conn.names] : ops.names;
  const log: string[] = [];
  const step = async () => {
    const r = rand.next(), dev = rand.pick(net.devices)!;
    if (net.queue.length && r < 0.45) { const p = rand.pick(net.queue)!; log.push(`deliver ${p.dev.name} ${p.init.method ?? 'GET'} ${p.url.slice(-14)}`); await net.deliver(p); }
    else if (r < 0.52) { log.push(`${dev.name} sync`); if (!dev.running && dev.online) dev.running = dev.client.sync().finally(() => { dev.running = null; }); }
    else if (r < 0.57) { log.push(`${dev.name} ${dev.online ? 'offline' : 'online'}`); if (dev.online) await net.goOffline(dev); else dev.online = true; }
    else {
      const name = rand.pick(names)!; log.push(`${dev.name} ${name}`);
      if (conn?.table[name]) await conn.table[name]!(); else await ops.table[name]!(dev);
    }
    await net.tick();
  };
  for (let i = 0; i < steps; i++) await step();
  for (const d of net.devices) d.online = true;
  await net.settle(() => net.devices.every((d) => !d.running));
  for (let round = 0; round < 6; round++) {
    for (const d of net.devices) { const p = d.client.sync(); let done = false; p.finally(() => { done = true; }); await net.settle(() => done); }
  }
  const view = serverView(await server.rows()), want = canon(view), bad: string[] = [];
  for (const d of net.devices) if (canon(d.store) !== want) bad.push(`${d.name} differs from the server`);
  bad.push(...judge(view, o));
  return bad.length ? [`seed ${seed} (${mode}):`, ...bad.slice(0, 6), `last steps: ${log.slice(-12).join(' | ')}`] : [];
}
