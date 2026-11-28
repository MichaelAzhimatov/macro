// 0.5 sync-client — pushes local changes to the 0.4 server and pulls the rest; local data is never lost
import { importJson } from '../0.3-import-export';
import type { Store } from '../0.2-storage-sync';
import type { Day } from '../0.1-data-model';
import { mergeDay } from './merge';

export interface SyncOptions {
  baseUrl: string;
  token: string;
  store: Store;
  lists?: Record<string, (raw: unknown) => { items: unknown[]; errors: string[] }>;
  fetch?: typeof fetch;
  now?: () => Date;
}
export interface SyncResult { status: 'ok' | 'offline' | 'rejected' | 'error'; message: string; pushed: number; pulled: number }

const MESSAGE = { ok: 'Synced', offline: 'Not synced — offline', rejected: 'Sync key rejected', error: 'Not synced — server error' };
const PULL_DAYS = 60;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const asDay = (v: unknown): Day | undefined => importJson(JSON.stringify([v])).days[0];

interface Ctx { o: SyncOptions; store: Store; fetch: typeof fetch; bad: boolean; pushed: number; pulled: number }
type Reply = { ok: boolean; json: { updated_at?: string; value?: unknown } | null };

/** The token appears only in this header. Throws 'offline' or 'rejected'; other failures set `bad` and return ok:false. */
async function call(c: Ctx, method: string, path: string, body?: unknown): Promise<Reply> {
  let res: Response;
  try {
    res = await c.fetch(c.o.baseUrl + path, { method, headers: { authorization: `Bearer ${c.o.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new Error('offline'); }
  if (res.status === 401) throw new Error('rejected');
  if (!res.ok && res.status !== 404) c.bad = true;
  return { ok: res.ok, json: res.ok ? ((await res.json().catch(() => null)) as Reply['json']) : null };
}

/** Pull one whole record. Server wins unless a newer local change is waiting to be pushed. */
async function pullRecord(c: Ctx, key: string, path: string, local: () => unknown, write: (v: any) => void) {
  const r = await call(c, 'GET', path);
  if (!r.ok || r.json?.value == null) return;
  const stamp = c.store.dirty()[key];
  if (stamp && stamp >= (r.json.updated_at ?? '')) return;
  if (!same(local(), r.json.value)) { c.store.quietly(() => write(r.json!.value)); c.pulled++; }
  if (stamp) c.store.clean(key, stamp);
}

async function pullDays(c: Ctx, from: string) {
  const r = await call(c, 'GET', `/api/data/days?from=${from}`);
  const list = Array.isArray(r.json?.value) ? r.json.value : [];
  for (const raw of list) {
    const server = asDay(raw);
    if (!server) continue;
    const key = `day:${server.date}`, stamp = c.store.dirty()[key];
    const local = c.store.loadDays().find((d) => d.date === server.date);
    if (stamp && !local) continue;                                   // deleted here, waiting to be pushed
    if (!stamp || !local) { if (!same(local, server)) { c.store.quietly(() => c.store.saveDay(server)); c.pulled++; } continue; }
    const one = await call(c, 'GET', `/api/data/days/${server.date}`);   // dirty on both sides: needs the server's time
    const localNewer = stamp > (one.json?.updated_at ?? '');
    const merged = localNewer ? mergeDay(local, server) : mergeDay(server, local);
    c.store.quietly(() => c.store.saveDay(merged));
    if (same(merged, server)) c.store.clean(key, stamp); else c.pulled++;
  }
}

async function pull(c: Ctx) {
  const from = new Date((c.o.now ?? (() => new Date()))().getTime() - PULL_DAYS * 86_400_000).toISOString().slice(0, 10);
  await pullDays(c, from);
  await pullRecord(c, 'foods', '/api/data/foods', () => c.store.loadFoods(), (v) => c.store.saveFoods(v));
  await pullRecord(c, 'targets', '/api/data/targets', () => c.store.loadTargets(), (v) => c.store.saveTargets(v));
  for (const [name, validate] of Object.entries(c.o.lists ?? {})) {
    await pullRecord(c, `list:${name}`, `/api/data/lists/${name}`, () => c.store.loadList(name, validate), (v) => c.store.saveList(name, v, validate));
  }
}

async function pushKey(c: Ctx, key: string, stamp: string) {
  const [kind, name = ''] = key.split(/:(.*)/s);
  const { store } = c;
  let r: Reply;
  if (kind === 'day') {
    const day = store.loadDays().find((d) => d.date === name);
    r = await call(c, day ? 'PUT' : 'DELETE', `/api/data/days/${name}`, day);
  } else if (kind === 'foods') r = await call(c, 'PUT', '/api/data/foods', store.loadFoods());
  else if (kind === 'targets') {
    const t = store.loadTargets();
    if (!t) return store.clean(key, stamp);
    r = await call(c, 'PUT', '/api/data/targets', t);
  } else if (kind === 'list' && c.o.lists?.[name]) r = await call(c, 'PUT', `/api/data/lists/${name}`, store.loadList(name, c.o.lists[name]!));
  else return;
  if (r.ok) { store.clean(key, stamp); c.pushed++; }
}

const push = async (c: Ctx) => { for (const [k, s] of Object.entries(c.store.dirty())) await pushKey(c, k, s); };

/** Runs one operation, turning failures into a status the UI can show. Local data is never touched on failure. */
async function run(o: SyncOptions, op: (c: Ctx) => Promise<void>): Promise<SyncResult> {
  const c: Ctx = { o, store: o.store, fetch: o.fetch ?? globalThis.fetch.bind(globalThis), bad: false, pushed: 0, pulled: 0 };
  let status: SyncResult['status'] = 'ok';
  try { await op(c); if (c.bad) status = 'error'; } catch (e) {
    status = e instanceof Error && (e.message === 'offline' || e.message === 'rejected') ? e.message : 'error';
  }
  return { status, message: MESSAGE[status], pushed: c.pushed, pulled: c.pulled };
}

export const syncClient = (o: SyncOptions) => ({
  push: () => run(o, push),
  pull: () => run(o, pull),
  sync: () => run(o, async (c) => { await pull(c); await push(c); }),
});
