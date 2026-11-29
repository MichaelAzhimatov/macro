// 0.4 sync-server — GET/PUT /api/data/rows/<table>: read changes after a cursor, merge rows in (validated like every other endpoint)
import { isRow, type Row } from '../0.2-storage-sync';
import { readBody } from './body';
import type { Db } from './db';
import { reply } from './reply';
import { isTable, MAX_ID, MAX_ROW, MAX_ROWS, putRows, rowsSince, type Rejected } from './rows';

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

export async function rowsRoute(request: Request, url: URL, seg: string[], db: Db, cors: Record<string, string>): Promise<Response> {
  const table = seg[1];
  if (!table || !isTable(table) || seg.length !== 2) return reply({ error: 'not found' }, 404, cors);
  if (request.method === 'GET') {
    const since = url.searchParams.get('since') ?? '0', lim = url.searchParams.get('limit') ?? '500';
    if (!/^\d{1,12}$/.test(since) || !/^\d{1,3}$/.test(lim) || +lim < 1 || +lim > MAX_ROWS) return reply({ error: 'since must be a whole number, limit 1-500' }, 400, cors);
    return reply(await rowsSince(db, table, +since, +lim), 200, cors);
  }
  if (request.method !== 'PUT') return reply({ error: 'method not allowed' }, 405, { ...cors, allow: 'GET, PUT' });
  const text = await readBody(request);
  if (text === null) return reply({ error: 'body over 1 MB' }, 413, cors);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return reply({ error: 'unreadable', problems: ['not valid JSON'] }, 422, cors); }
  const rows = (body as { rows?: unknown } | null)?.rows;
  if (typeof body !== 'object' || body === null || !Array.isArray(rows)) return reply({ error: 'unreadable', problems: ['expected {rows: [...]}'] }, 422, cors);
  if (rows.length > MAX_ROWS) return reply({ error: 'too many rows in one request' }, 413, cors);
  // only the body itself can make the whole request fail; a bad row is named and skipped, the others are stored
  const rejected: Rejected[] = [], good: Row[] = [];
  rows.forEach((r, i) => {
    const id = typeof r?.id === 'string' ? r.id : `#${i + 1}`;
    if (!isRow(r)) rejected.push({ id, reason: 'not a row (id, date and rev are required)' });
    else if (r.id.length > MAX_ID) rejected.push({ id, reason: `id is longer than ${MAX_ID} characters` });
    else if (bytes(r) > MAX_ROW) rejected.push({ id, reason: 'row over 20 KB' });
    else good.push(r);
  });
  const done = await putRows(db, table, good);
  return reply({ seq: done.seq, rejected: [...rejected, ...done.rejected] }, 200, cors);
}
