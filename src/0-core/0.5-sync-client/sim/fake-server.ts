// 0.5 sync-client — test support: the 0.4 server contract as pure state (rows, If-Match, If-None-Match)
export const TOKEN = 'secret-token-123';
export const BASE = 'https://sync.example.test';
export interface Row { body: unknown; updated_at: string }
export interface Reply { status: number; json: unknown }

/** `strict` follows the final contract: create needs If-None-Match: *, update needs If-Match: <updated_at>, else 428. */
export function createServer(strict = true) {
  const rows = new Map<string, Row>();
  let tick = 0;
  const stamp = () => new Date(Date.parse('2030-01-10T00:00:00Z') + ++tick * 1000).toISOString();
  const keyOf = (seg: string[]) => (seg[0] === 'days' && seg[1] ? `day:${seg[1]}` : seg[0] === 'lists' ? `list:${seg[1]}` : seg[0]!);

  function handle(method: string, url: string, headers: Headers, bodyText?: string): Reply {
    if (headers.get('authorization') !== `Bearer ${TOKEN}`) return { status: 401, json: {} };
    const u = new URL(url);
    const seg = u.pathname.replace('/api/data/', '').split('/');
    if (seg[0] === 'days' && !seg[1]) {
      const from = u.searchParams.get('from') ?? '';
      const days = [...rows].filter(([k]) => k.startsWith('day:') && k.slice(4) >= from).map(([, r]) => r.body);
      return { status: 200, json: { updated_at: null, value: days } };
    }
    const key = keyOf(seg), row = rows.get(key);
    if (method === 'GET') return row ? { status: 200, json: { updated_at: row.updated_at, value: row.body } } : { status: 404, json: { error: 'not found' } };
    if (method !== 'PUT') return { status: 405, json: {} };
    const ifMatch = headers.get('if-match'), ifNone = headers.get('if-none-match');
    const stale = { error: 'changed since you read it', current: row ? { updated_at: row.updated_at, value: row.body } : null };   // the shape 0.4 sends
    if (strict) {
      if (!ifMatch && ifNone !== '*') return { status: 428, json: { error: 'precondition required' } };
      if (ifNone === '*' && row) return { status: 412, json: stale };
      if (ifMatch && row?.updated_at !== ifMatch) return { status: 412, json: stale };
    }
    const updated_at = stamp();
    rows.set(key, { body: JSON.parse(String(bodyText)), updated_at });
    return { status: 200, json: { updated_at, warnings: [] } };
  }
  /** A write made on the server itself (the coach, the connector). */
  const put = (key: string, body: unknown) => rows.set(key, { body, updated_at: stamp() });
  return { rows, handle, put };
}
