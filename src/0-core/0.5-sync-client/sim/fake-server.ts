// 0.5 sync-client — test support: the server contract as pure state: whole records with If-Match, and row tables the server merges itself
import { canon, isRow, pickRow, type Row } from '../../0.2-storage-sync';

export const TOKEN = 'secret-token-123';
export const BASE = 'https://sync.example.test';
export interface Rec { body: unknown; updated_at: string }
export interface Reply { status: number; json: unknown }

/** `strict` follows the final contract: create needs If-None-Match: *, update needs If-Match: <updated_at>, else 428. */
export function createServer(strict = true) {
  const rows = new Map<string, Rec>();
  /** Row tables: the server merges every row it is sent with the one it holds (the same rule as on a phone), and numbers each change. */
  const rowTables = new Map<string, Map<string, { row: Row; seq: number }>>();
  let seq = 0;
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
    if (seg[0] === 'rows' && seg[1] && !seg[2]) return handleRows(method, seg[1], u, bodyText);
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
  function handleRows(method: string, table: string, u: URL, bodyText?: string): Reply {
    const t = rowTables.get(table) ?? rowTables.set(table, new Map()).get(table)!;
    if (method === 'GET') {
      const since = Number(u.searchParams.get('since') ?? 0);
      const changed = [...t.values()].filter((x) => x.seq > since).sort((a, b) => a.seq - b.seq);
      const page = changed.slice(0, 500), more = changed.length > page.length;
      return { status: 200, json: { rows: page.map((x) => x.row), seq: more ? page[page.length - 1]!.seq : seq, more } };
    }
    if (method !== 'PUT') return { status: 405, json: {} };
    const rejected: { id: string; reason: string }[] = [];
    for (const r of (JSON.parse(String(bodyText)).rows as unknown[]).filter(isRow)) {
      if (r.id.length > 100) { rejected.push({ id: r.id, reason: 'id longer than 100 characters' }); continue; }
      if (table === 'meals' && Number(r.cal) > 100000) { rejected.push({ id: r.id, reason: 'cal out of range' }); continue; }
      const have = t.get(r.id), picked = have ? pickRow(have.row, r) : r;
      if (!have || canon(picked) !== canon(have.row)) t.set(r.id, { row: picked, seq: ++seq });
    }
    return { status: 200, json: { seq, rejected } };
  }
  /** Every stored row, for the end-of-run comparison. */
  const allRows = () => [...rowTables].flatMap(([table, t]) => [...t.values()].map((x) => [table, x.row] as const));
  /** A write made on the server itself (the coach, the connector). */
  const put = (key: string, body: unknown) => rows.set(key, { body, updated_at: stamp() });
  /** The server loses data (a restore from an old backup): rows are replaced as given, with new sequence numbers, no merging. */
  const forceRows = (table: string, rs: Row[]) => { const t = rowTables.get(table) ?? rowTables.set(table, new Map()).get(table)!; for (const r of rs) t.set(r.id, { row: r, seq: ++seq }); };
  return { rows, handle, put, allRows, forceRows, putRows: (table: string, rs: Row[]) => handleRows('PUT', table, new URL('https://x.test/'), JSON.stringify({ rows: rs })) };
}
