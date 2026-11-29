// 0.4 sync-server — GET/PUT (If-Match conditional) for days, foods, targets and lists; stores only what the app's readers accept
import { daysReader, foodsReader, targetsReader, listReader } from '../0.2-storage-sync';
import { isValidIso } from '../0.3-import-export';
import { authorized, type Kv, type RateLimiter } from './auth';
import type { Db } from './db';
import { readBody } from './body';
import { getDays, getRow, putRow, TooLargeError } from './repo';
import { migrateDays, migrationStarted, moveDay, daysMoved } from './migrate';
import { reply } from './reply';
import { rowsRoute } from './rows-route';
import { runProbe } from './probe';

export interface DataEnv { OWNER_TOKEN?: string; APP_ORIGIN?: string; RL_AUTH?: RateLimiter; OAUTH_KV?: Kv; PROBE?: string }
/** One validator per list name, injected so core never imports feature blocks. */
export type ListValidators = Record<string, (raw: unknown) => { items: unknown[]; errors: string[] }>;
/** Reads one parsed PUT body into a clean value; `value: null` means "refuse". */
type Read = (body: unknown) => { value: unknown; errors: string[] };

const LOCK_AFTER = 20, LOCK_SECONDS = 900; // failed logins per address, and how long the lock lasts
const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** True for a cleaned value that holds nothing: no items, or foods and composites both empty. */
const isEmpty = (v: unknown): boolean =>
  Array.isArray(v) ? v.length === 0 : isPlain(v) && Array.isArray(v.foods) && v.foods.length === 0 && Array.isArray(v.composites) && v.composites.length === 0;
const bad = (why: string) => ({ value: null, errors: [why] });
const viaText = <T>(reader: (t: string) => { value: T; errors: string[] }): Read => (b) => reader(JSON.stringify(b));

/** Which stored row a path means, and how to read a PUT body for it. */
function target(seg: string[], lists: ListValidators): { kind: string; key: string; read: Read } | null {
  const [a, b] = seg;
  if (a === 'foods' && seg.length === 1) {
    const read = viaText(foodsReader);
    return { kind: 'foods', key: '', read: (x) => (isPlain(x) && Array.isArray(x.foods) && Array.isArray(x.composites) ? read(x) : bad('expected {foods: [], composites: []}')) };
  }
  if (a === 'targets' && seg.length === 1) return { kind: 'targets', key: '', read: (x) => (isPlain(x) ? viaText(targetsReader)(x) : bad('expected an object')) };
  if (a === 'lists' && b && Object.hasOwn(lists, b) && seg.length === 2) return { kind: 'list', key: b, read: viaText(listReader(lists[b]!)) };
  if (a === 'days' && b && isValidIso(b) && seg.length === 2) {
    return { kind: 'day', key: b, read: (x) => { // exactly one plain object
      if (!isPlain(x)) return bad('expected one day object');
      const r = daysReader(JSON.stringify([x]));
      const day = r.value[0];
      return !day || day.date !== b ? bad(`body must be the day ${b}`) : { value: day, errors: r.errors };
    } };
  }
  return null;
}

export async function handle(request: Request, db: Db, env: DataEnv, lists: ListValidators = {}): Promise<Response> {
  try { return await route(request, db, env, lists); } catch (e) {
    if (e instanceof TooLargeError) return reply({ error: 'value over 1 MB' }, 413, { vary: 'origin' });
    return reply({ error: 'internal error' }, 500, { vary: 'origin' });
  }
}

async function route(request: Request, db: Db, env: DataEnv, lists: ListValidators): Promise<Response> {
  const origin = request.headers.get('origin');
  const cors: Record<string, string> = env.APP_ORIGIN && origin === env.APP_ORIGIN ? { 'access-control-allow-origin': origin, vary: 'origin' } : { vary: 'origin' };
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, POST', 'access-control-allow-headers': 'authorization, content-type, if-match, if-none-match' } });
  }
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) return reply({ error: 'missing client address' }, 400, cors); // always present behind Cloudflare; absent means not through it
  // 1. every request counts against the per-address ceiling, before the token is looked at, so a 200 cannot be spotted by guessing
  if (env.RL_AUTH && !(await env.RL_AUTH.limit({ key: ip })).success) return reply({ error: 'too many requests' }, 429, { ...cors, 'retry-after': '60' });
  // 2. an address with too many failed logins is locked, checked before the token compare
  if (await env.OAUTH_KV?.get(`datalock:${ip}`)) return reply({ error: 'too many failed attempts' }, 429, { ...cors, 'retry-after': String(LOCK_SECONDS) });
  if (!(await authorized(request, env.OWNER_TOKEN))) {
    const failed = (Number(await env.OAUTH_KV?.get(`datafail:${ip}`)) || 0) + 1;
    await env.OAUTH_KV?.put(`datafail:${ip}`, String(failed), { expirationTtl: LOCK_SECONDS });
    if (failed >= LOCK_AFTER) await env.OAUTH_KV?.put(`datalock:${ip}`, '1', { expirationTtl: LOCK_SECONDS });
    return reply({ error: 'unauthorized' }, 401, { ...cors, 'www-authenticate': 'Bearer' });
  }
  await env.OAUTH_KV?.delete(`datafail:${ip}`); // a good login starts the count over
  const url = new URL(request.url);
  const seg = url.pathname.replace(/^\/api\/data\/?/, '').split('/').filter(Boolean);
  if (!url.pathname.startsWith('/api/data')) return reply({ error: 'not found' }, 404, cors);

  if (seg[0] === 'rows') return rowsRoute(request, url, seg, db, cors);
  if (seg[0] === '_probe' && seg.length === 1 && env.PROBE === '1') {   // throw-away: after the token and rate limit above; off unless PROBE=1 is set
    return request.method === 'POST' ? reply(await runProbe(db), 200, cors) : reply({ error: 'method not allowed' }, 405, { ...cors, allow: 'POST' });
  }
  if (seg[0] === 'migrate' && seg.length === 1) {   // one-off: old day records into the row tables, in chunks; repeat until remaining is 0
    return request.method === 'POST' ? reply(await migrateDays(db, 100), 200, cors) : reply({ error: 'method not allowed' }, 405, { ...cors, allow: 'POST' });
  }
  if (seg.length === 1 && seg[0] === 'days' && request.method === 'GET') {
    const from = url.searchParams.get('from') ?? '0000-00-00', to = url.searchParams.get('to') ?? '9999-99-99';
    if ((from !== '0000-00-00' && !isValidIso(from)) || (to !== '9999-99-99' && !isValidIso(to))) return reply({ error: 'from/to must be YYYY-MM-DD' }, 400, cors);
    return reply(await getDays(db, from, to), 200, cors);
  }
  const t = target(seg, lists);
  if (!t) return reply({ error: 'not found' }, 404, cors);

  if (request.method === 'GET') {
    const row = await getRow(db, t.kind, t.key);
    return row ? reply(row, 200, cors) : reply({ error: 'not found' }, 404, cors);
  }
  if (request.method !== 'PUT') return reply({ error: 'method not allowed' }, 405, { ...cors, allow: 'GET, PUT' });

  if (t.kind === 'day' && (await daysMoved(db))) return reply({ error: 'moved to rows — update the app' }, 410, cors);   // nobody reads that store any more
  const text = await readBody(request);
  if (text === null) return reply({ error: 'body over 1 MB' }, 413, cors);
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return reply({ error: 'unreadable', problems: ['not valid JSON'] }, 422, cors); }
  const r = t.read(parsed);
  // refuse when nothing readable survived, so a bad request can never replace good data with an empty value
  const empty = r.value == null || (r.errors.length > 0 && isEmpty(r.value));
  if (empty) return reply({ error: 'unreadable', problems: r.errors }, 422, cors);
  // the server decides conflicts: update the version you saw (If-Match), or create the row (If-None-Match: *)
  const current = await getRow(db, t.kind, t.key);
  const ifMatch = request.headers.get('if-match');
  const create = !ifMatch && request.headers.get('if-none-match') === '*';
  if (!ifMatch && !create) return reply({ error: 'send If-Match: <updated_at> to update, or If-None-Match: * to create' }, 428, cors);
  if ((create && current) || (ifMatch && ifMatch !== current?.updated_at)) return reply({ error: 'changed since you read it', current: current ?? null }, 412, cors);
  const updated_at = await putRow(db, t.kind, t.key, r.value, current?.updated_at ?? null);
  if (!updated_at) return reply({ error: 'changed since you read it', current: (await getRow(db, t.kind, t.key)) ?? null }, 412, cors);
  if (t.kind === 'day' && (await migrationStarted(db))) await moveDay(db, r.value as never);   // a migration has begun: an old-style save always also goes to the rows
  return reply({ updated_at, warnings: r.errors }, 200, cors);
}
