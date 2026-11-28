// 0.4 sync-server — GET/PUT/DELETE for days, foods, targets and lists; stores only what the app's readers accept
import { daysReader, foodsReader, targetsReader, listReader } from '../0.2-storage-sync';
import { isValidIso } from '../0.3-import-export';
import { authorized } from './auth';
import type { Db } from './db';

export interface DataEnv { OWNER_TOKEN?: string; APP_ORIGIN?: string }
/** One validator per list name, injected so core never imports feature blocks. */
export type ListValidators = Record<string, (raw: unknown) => { items: unknown[]; errors: string[] }>;
type Read = (text: string) => { value: unknown; errors: string[] };

const OWNER = 'owner';
const MAX_BODY = 1_000_000;

const reply = (body: unknown, status: number, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });

/** Which stored row a path means, and how to read a PUT body for it. */
function target(seg: string[], lists: ListValidators): { kind: string; key: string; read: Read } | null {
  const [a, b] = seg;
  if (a === 'foods' && seg.length === 1) return { kind: 'foods', key: '', read: foodsReader };
  if (a === 'targets' && seg.length === 1) return { kind: 'targets', key: '', read: targetsReader };
  if (a === 'lists' && b && lists[b] && seg.length === 2) return { kind: 'list', key: b, read: listReader(lists[b]) };
  if (a === 'days' && b && isValidIso(b) && seg.length === 2) {
    return { kind: 'day', key: b, read: (t) => { // the body is one Day; the reader wants a list
      const r = daysReader(`[${t}]`);
      const day = r.value[0];
      return day && day.date !== b ? { value: null, errors: [...r.errors, `body must be the day ${b}`] } : { value: day, errors: r.errors };
    } };
  }
  return null;
}

export async function handle(request: Request, db: Db, env: DataEnv, lists: ListValidators = {}): Promise<Response> {
  const origin = request.headers.get('origin');
  const cors: Record<string, string> = env.APP_ORIGIN && origin === env.APP_ORIGIN ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type' } });
  }
  if (!(await authorized(request, env.OWNER_TOKEN))) return reply({ error: 'unauthorized' }, 401, { ...cors, 'www-authenticate': 'Bearer' });
  const url = new URL(request.url);
  const seg = url.pathname.replace(/^\/api\/data\/?/, '').split('/').filter(Boolean);
  if (!url.pathname.startsWith('/api/data')) return reply({ error: 'not found' }, 404, cors);

  if (seg.length === 1 && seg[0] === 'days' && request.method === 'GET') {
    const from = url.searchParams.get('from') ?? '0000-00-00', to = url.searchParams.get('to') ?? '9999-99-99';
    if ((from !== '0000-00-00' && !isValidIso(from)) || (to !== '9999-99-99' && !isValidIso(to))) return reply({ error: 'from/to must be YYYY-MM-DD' }, 400, cors);
    const rows = await db.all<{ body: string; updated_at: string }>(
      "select body, updated_at from user_data where owner_id = ? and kind = 'day' and key >= ? and key <= ? order by key", [OWNER, from, to]);
    return reply({ updated_at: rows.map((r) => r.updated_at).sort().pop() ?? null, value: rows.map((r) => JSON.parse(r.body)) }, 200, cors);
  }
  const t = target(seg, lists);
  if (!t) return reply({ error: 'not found' }, 404, cors);
  const where = [OWNER, t.kind, t.key];

  if (request.method === 'GET') {
    const [row] = await db.all<{ body: string; updated_at: string }>('select body, updated_at from user_data where owner_id = ? and kind = ? and key = ?', where);
    return row ? reply({ updated_at: row.updated_at, value: JSON.parse(row.body) }, 200, cors) : reply({ error: 'not found' }, 404, cors);
  }
  if (request.method === 'DELETE' && t.kind === 'day') {
    await db.all('delete from user_data where owner_id = ? and kind = ? and key = ?', where);
    return reply({ deleted: t.key }, 200, cors);
  }
  if (request.method !== 'PUT') return reply({ error: 'method not allowed' }, 405, { ...cors, allow: t.kind === 'day' ? 'GET, PUT, DELETE' : 'GET, PUT' });

  const text = await request.text();
  if (text.length > MAX_BODY) return reply({ error: 'body over 1 MB' }, 413, cors);
  const r = t.read(text);
  const empty = r.value == null || (Array.isArray(r.value) && r.value.length === 0 && r.errors.length > 0);
  if (empty) return reply({ error: 'unreadable', problems: r.errors }, 422, cors);
  const updated_at = new Date().toISOString();
  await db.all(
    'insert into user_data (owner_id, kind, key, body, updated_at) values (?, ?, ?, ?, ?) on conflict (owner_id, kind, key) do update set body = excluded.body, updated_at = excluded.updated_at',
    [...where, JSON.stringify(r.value), updated_at]);
  return reply({ updated_at, warnings: r.errors }, 200, cors);
}
