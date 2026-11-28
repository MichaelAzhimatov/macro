// 0.5 sync-client — test support: seeded multi-device simulation; returns what went wrong (empty = sync is sound)
import { localStore, memoryBackend } from '../../0.2-storage-sync';
import type { Store } from '../../0.2-storage-sync';
import { importJson } from '../../0.3-import-export';
import { fakeServer, type SimServer } from './servers';
import type { Rng } from './prng';
import { listOk, network, type Device } from './net';
import { rng } from './prng';
import { oracle, type Oracle } from './oracle';
import { judge } from './judge';
import { dayOps } from './ops';
import { foodOps } from './food-ops';
import { chaosOps } from './chaos-ops';
import { finaleEdit, finaleWrite } from './finale';

/** What every phone must agree on. Days older than the 60 a phone pulls are left out: they live on the phone that made them and on the server. */
const canon = (s: Store) => JSON.stringify({ days: s.loadDays().filter((d) => d.date >= '2030-01-01'), foods: s.loadFoods(), targets: s.loadTargets(), review: s.loadList('review', listOk) });

/** The server's rows read through a fresh store, so they are compared in the same normalised form as the phones. */
function serverView(rows: Map<string, { body: unknown }>): Store {
  const s = localStore(memoryBackend());
  const into = s as unknown as { absorbDay?: (d: unknown) => void; absorbFoods?: (f: unknown) => void; absorbTargets?: (t: unknown) => void };
  for (const [k, r] of rows) {
    if (k.startsWith('day:')) { const d = importJson(JSON.stringify([r.body])).days[0]!; into.absorbDay!(d); }
    if (k === 'foods') into.absorbFoods!(r.body);
    if (k === 'targets') into.absorbTargets!(r.body);
    if (k.startsWith('list:')) s.saveList(k.slice(5), r.body as unknown[], listOk);
  }
  return s;
}

/** What a run talks to: a server, the phones, and optionally more operations (e.g. the real connector) that replace some of ours. */
export interface SimEnv {
  server: SimServer;
  devices: string[];
  extra?: (rand: Rng, o: Oracle, nextId: () => number) => { table: Record<string, () => Promise<void>>; names: string[] };
  drop?: string[];
  label: string;
}
/** My own model of 0.4 ('fake'), or the same without the header checks ('lax'). */
/** Without the header checks the server can lose a push, so a phone that cleared its storage on the strength of a "synced" mark could lose data for real, and days older than the pull window are only protected by If-Match: those operations are left out. */
export const fakeEnv = (strict = true): SimEnv => ({ server: fakeServer(strict), devices: ['A', 'B', 'C', 'D'], label: strict ? 'fake' : 'lax', drop: strict ? [] : ['clearStorage', 'corrupt', 'logOld'] });

export async function simulate(seed: number, steps: number, env: SimEnv): Promise<string[]> {
  const rand = rng(seed), { server } = env, o = oracle();
  const net = network(server, rand);
  const base = Date.parse('2030-03-05T00:00:00Z');
  for (const n of env.devices) net.addDevice(n, base);
  let id = 0;
  const ctx = { rand, o, nextId: () => ++id };
  const busy = (d: Device) => !!d.running || net.queue.some((q) => q.dev === d);
  const coach = async () => {   // the coach writes a list on the server itself
    const item = `r${++id}`;
    o.lists.add(item);
    await server.putList('review', [...o.lists].map((x) => ({ id: x })));
  };
  const table: Record<string, (dev: Device) => void | Promise<void>> = {
    ...dayOps(ctx), ...foodOps(ctx), ...chaosOps(ctx, (d) => net.install(d, memoryBackend(), base), busy), coach,
  };
  const conn = env.extra?.(rand, o, () => ++id) ?? null;
  /** Edits, weigh-ins and target changes are where a missing rev hides, so they come up more often than the rest. */
  const heavy: Record<string, number> = { edit: 4, weigh: 3, targets: 3, editFood: 3, staleEdit: 2, delete: 2 };
  const base0 = [...Object.keys(table).filter((n) => !env.drop?.includes(n)), ...(conn?.names ?? [])];
  const names = base0.flatMap((n) => Array(heavy[n] ?? 1).fill(n) as string[]);
  const log: string[] = [];
  /** A sync during which the phone held unacknowledged damage must not have pushed (and so cleared) anything of the damaged kind. */
  const guarded = (dev: Device) => {
    const damaged = new Set<string>(dev.store.damaged()), dirty = Object.keys(dev.store.dirty()), acks = dev.acks;
    const kindOf = (k: string) => (k.startsWith('day:') ? 'days' : k);
    return dev.client.sync().then(() => {
      const still = dev.store.dirty(), now = new Set<string>(dev.store.damaged());
      const sent = dirty.filter((k) => damaged.has(kindOf(k)) && now.has(kindOf(k)) && !(k in still));
      if (dev.acks === acks && sent.length) o.violations.push(`${dev.name} pushed ${sent.join(', ')} while holding unacknowledged damage`);
    }).finally(() => { dev.running = null; });
  };
  const step = async () => {
    const r = rand.next(), dev = rand.pick(net.devices)!;
    if (net.queue.length && r < 0.45) { const p = rand.pick(net.queue)!; log.push(`deliver ${p.dev.name} ${p.init.method ?? 'GET'} ${p.url.slice(-14)}`); await net.deliver(p); }
    else if (r < 0.52) { log.push(`${dev.name} sync`); if (!dev.running && dev.online) dev.running = guarded(dev); }
    else if (r < 0.57) { log.push(`${dev.name} ${dev.online ? 'offline' : 'online'}`); if (dev.online) await net.goOffline(dev); else dev.online = true; }
    else {
      const name = rand.pick(names)!; log.push(`${dev.name} ${name}`);
      if (conn?.table[name]) await conn.table[name]!(); else await table[name]!(dev);
    }
    await net.tick();
  };
  for (let i = 0; i < steps; i++) await step();
  for (const d of net.devices) { d.online = true; d.store.acknowledgeProblems(); }
  await net.settle(() => net.devices.every((d) => !d.running));
  const converge = async () => {
    for (let round = 0; round < 6; round++) {
      for (const d of [...net.devices].sort(() => rand.next() - 0.5)) { const p = d.client.sync();   // a different order every round
        let done = false; p.finally(() => { done = true; }); await net.settle(() => done); }
    }
  };
  await converge();
  const bad: string[] = [];
  const check = async (when: string) => {
    const view = serverView(await server.rows()), want = canon(view);
    for (const d of net.devices) if (canon(d.store) !== want) bad.push(`${when}: ${d.name} differs from the server`);
    bad.push(...judge(view, o).map((b) => `${when}: ${b}`));
    return view;
  };
  await check('converged');
  finaleWrite(rand, o, net.devices, ctx.nextId);   // then write on every phone, converge, and edit on top: each later edit must win everywhere
  await converge();
  await check('after writing');
  finaleEdit(rand, o, net.devices);
  await converge();
  await check('after editing');
  return bad.length ? [`seed ${seed} (${env.label}):`, ...bad.slice(0, 6), `last steps: ${log.slice(-Number(process.env.SIM_LOG ?? 12)).join(' | ')}`] : [];
}
