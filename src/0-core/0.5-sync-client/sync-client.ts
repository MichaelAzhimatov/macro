// 0.5 sync-client — pushes local changes to the 0.4 server and pulls the rest; nothing local is ever lost
import { normalizeDay } from '../0.3-import-export';
import { canon } from '../0.2-storage-sync';
import type { Store } from '../0.2-storage-sync';

export interface SyncOptions {
  baseUrl: string;
  token: string;
  store: Store;
  /** Lists the coach writes on the server (name -> validator). The phone only reads them. */
  lists?: Record<string, (raw: unknown) => { items: unknown[]; errors: string[] }>;
  fetch?: typeof fetch;
  now?: () => Date;
}
export interface SyncResult { status: 'ok' | 'offline' | 'rejected' | 'error' | 'conflict' | 'too-large' | 'damaged'; message: string; pushed: number; pulled: number }

const MESSAGE = { ok: 'Synced', offline: 'Not synced — offline', rejected: 'Sync key rejected', error: 'Not synced — server error', conflict: 'Not synced — changed elsewhere, try again',
  'too-large': 'Not synced — your food table is too large; remove some foods', damaged: 'Not synced — some data on this phone is damaged; review it and confirm first' };
const PULL_DAYS = 60;
const RETRIES = 3;

interface Ctx { o: SyncOptions; store: Store; fetch: typeof fetch; bad: boolean; conflict: boolean; tooLarge: boolean; held: boolean; pushed: number; pulled: number }
type Copy = { updated_at?: string; value?: unknown };
type Reply = { ok: boolean; status: number; json: (Copy & { current?: Copy | null }) | null };
/** What one record needs: where it lives, how to take a server copy in, how to read the local copy. */
interface Rec { key: string; path: string; absorb: (v: unknown) => void; local: () => unknown; same: (v: unknown) => boolean }

/** The token appears only in this header. Throws 'offline' or 'rejected'; other failures come back as a status. */
async function call(c: Ctx, method: string, path: string, body?: unknown, extra: Hdrs = {}): Promise<Reply> {
  let res: Response;
  try {
    res = await c.fetch(c.o.baseUrl + path, { method, headers: { authorization: `Bearer ${c.o.token}`, 'content-type': 'application/json', ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new Error('offline'); }
  if (res.status === 401) throw new Error('rejected');
  return { ok: res.ok, status: res.status, json: (await res.json().catch(() => null)) as Reply['json'] };
}
type Hdrs = { [k: string]: string };

/** Take a server copy in. Anything the server lacks stays here and is marked for pushing. */
function take(c: Ctx, r: Rec, value: unknown, tag?: string) {
  r.absorb(value);
  if (tag) c.store.setSeen(r.key, tag);
  if (!r.same(value)) c.store.mark(r.key);
  c.pulled++;
}

async function pullOne(c: Ctx, r: Rec) {
  const res = await call(c, 'GET', r.path);
  if (res.ok && res.json?.value != null) take(c, r, res.json.value, res.json.updated_at);
  else if (res.status !== 404) c.bad = true;
}

/** Push one record. A stale tag gets 412 with the server's copy: merge it in and try again. */
async function pushOne(c: Ctx, r: Rec) {
  for (let i = 0; i <= RETRIES; i++) {
    const stamp = c.store.dirty()[r.key];
    if (stamp === undefined) return;
    const body = r.local();
    if (body === undefined) return c.store.clean(r.key, stamp);
    const tag = c.store.seen(r.key);
    const res = await call(c, 'PUT', r.path, body, tag ? { 'if-match': tag } : { 'if-none-match': '*' });
    if (res.ok) { c.store.setSeen(r.key, res.json?.updated_at ?? ''); c.store.clean(r.key, stamp); c.pushed++; return; }
    if (res.status === 413) { c.tooLarge = true; return; }
    if (res.status !== 412) { c.bad = true; return; }
    const now = res.json?.current;   // 0.4 answers 412 with {error, current: {value, updated_at}} (null when the row does not exist)
    if (now?.value !== undefined) take(c, r, now.value, now.updated_at); else c.store.setSeen(r.key, '');
  }
  c.conflict = true;
}

const dayRecord = (c: Ctx, date: string): Rec => ({
  key: `day:${date}`, path: `/api/data/days/${date}`,
  absorb: (v) => c.store.absorbDay(normalizeDay(v)),
  local: () => c.store.loadDays().find((d) => d.date === date),
  same: (v) => canon(normalizeDay(v)) === canon(c.store.loadDays().find((d) => d.date === date)),
});
const foodsRecord = (c: Ctx): Rec => ({
  key: 'foods', path: '/api/data/foods', absorb: (v) => c.store.absorbFoods(v as never),
  local: () => { const f = c.store.loadFoods(); return f.foods.length || f.composites.length || Object.keys(f.deleted ?? {}).length ? f : undefined; },
  same: (v) => canon({ deleted: {}, ...(v as object) }) === canon(c.store.loadFoods()),
});
const targetsRecord = (c: Ctx): Rec => ({
  key: 'targets', path: '/api/data/targets', absorb: (v) => c.store.absorbTargets(v as never),
  local: () => c.store.loadTargets() ?? undefined, same: (v) => canon(v) === canon(c.store.loadTargets()),
});

async function pull(c: Ctx) {
  const from = new Date((c.o.now ?? (() => new Date()))().getTime() - PULL_DAYS * 86_400_000).toISOString().slice(0, 10);
  const list = await call(c, 'GET', `/api/data/days?from=${from}`);
  if (!list.ok) c.bad = true;
  for (const raw of Array.isArray(list.json?.value) ? list.json.value : []) {
    try { const r = dayRecord(c, normalizeDay(raw).date); take(c, r, raw); } catch { /* an unreadable server day is skipped */ }
  }
  await pullOne(c, foodsRecord(c));
  await pullOne(c, targetsRecord(c));
  for (const [name, validate] of Object.entries(c.o.lists ?? {})) {
    const res = await call(c, 'GET', `/api/data/lists/${name}`);
    const items = res.ok && res.json?.value != null ? validate(res.json.value).items : null;
    if (items && canon(items) !== canon(c.store.loadList(name, validate))) c.store.saveList(name, items, validate);
  }
}

const KIND = (key: string) => (key.startsWith('day:') ? 'days' : key);

/** Kinds with unreadable local data are held back until the owner acknowledges it. */
async function push(c: Ctx) {
  const damaged: string[] = c.store.damaged();
  for (const key of Object.keys(c.store.dirty())) {
    if (damaged.includes(KIND(key))) { c.held = true; continue; }
    if (key.startsWith('day:')) await pushOne(c, dayRecord(c, key.slice(4)));
    else if (key === 'foods') await pushOne(c, foodsRecord(c));
    else if (key === 'targets') await pushOne(c, targetsRecord(c));
  }
}

/** Runs one operation, turning failures into a status the UI can show. Local data is never lost on failure. */
async function run(o: SyncOptions, op: (c: Ctx) => Promise<void>): Promise<SyncResult> {
  const c: Ctx = { o, store: o.store, fetch: o.fetch ?? globalThis.fetch.bind(globalThis), bad: false, conflict: false, tooLarge: false, held: false, pushed: 0, pulled: 0 };
  let status: SyncResult['status'] = 'ok';
  try { c.store.initSync(); await op(c); status = c.tooLarge ? 'too-large' : c.held ? 'damaged' : c.conflict ? 'conflict' : c.bad ? 'error' : 'ok'; } catch (e) {
    status = e instanceof Error && (e.message === 'offline' || e.message === 'rejected') ? e.message : 'error';
  }
  return { status, message: MESSAGE[status], pushed: c.pushed, pulled: c.pulled };
}

export const syncClient = (o: SyncOptions) => ({
  push: () => run(o, push),
  pull: () => run(o, pull),
  sync: () => run(o, async (c) => { await pull(c); await push(c); }),
});
