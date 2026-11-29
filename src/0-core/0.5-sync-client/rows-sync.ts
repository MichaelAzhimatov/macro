// 0.5 sync-client — rows: pull what changed on the server since the cursor, push what changed here; the server merges, so there is no If-Match
import { canon, TABLES, type Row, type Table } from '../0.2-storage-sync';
import { call, type Ctx } from './ctx';

const ROW_KEY = /^([a-z_]+):(.+)@(\d{4}-\d{2}-\d{2})$/;
const BATCH = 100;
const parse = (key: string) => {
  const m = ROW_KEY.exec(key);
  return m && (TABLES as readonly string[]).includes(m[1]!) ? { table: m[1] as Table, id: m[2]!, date: m[3]! } : null;
};

/** Rows changed on the server since the last cursor, page by page. A row that differs from the merged local one (we hold more) is marked to push. */
async function pullTable(c: Ctx, t: Table) {
  for (let page = 0; page < 10_000; page++) {
    const since = c.store.cursor(t);
    const res = await call(c, 'GET', `/api/data/rows/${t}?since=${since}`);
    const body = res.json as unknown as { rows?: Row[]; seq?: number; more?: boolean } | null;
    if (!res.ok || !Array.isArray(body?.rows)) { if (res.status !== 404) c.bad = true; return; }
    c.store.absorbRows(t, body.rows);
    for (const r of body.rows) {
      const mine = c.store.getRow(t, r.date, r.id);
      if (mine && canon(mine) !== canon(r)) c.store.mark(`${t}:${r.id}@${r.date}`);
    }
    c.pulled += body.rows.length;
    if (c.store.cursor(t) !== since) continue;   // absorbing found damaged data, and the store reset the cursors: read from the start again
    if (typeof body.seq === 'number') c.store.setCursor(t, body.seq);
    if (!body.more) return;
  }
}
export const pullRows = async (c: Ctx) => { for (const t of TABLES) await pullTable(c, t); };

/** `rejected: [{id, reason}]` in a PUT reply: rows the server will never take. */
const refusals = (json: unknown): { id: string; reason: string }[] => {
  const list = (json as { rejected?: unknown } | null)?.rejected;
  return Array.isArray(list) ? list.flatMap((x) => (x && typeof x.id === 'string' ? [{ id: x.id, reason: String(x.reason ?? 'refused') }] : [])) : [];
};

/** Dirty rows, in batches per table. A row marked but gone from storage is just cleaned. Held while unreadable data is unacknowledged. */
export async function pushRows(c: Ctx) {
  const dirty = Object.entries(c.store.dirty()).flatMap(([key, stamp]) => { const p = parse(key); return p ? [{ key, stamp, ...p }] : []; });
  if (!dirty.length) return;
  if (c.store.damaged().includes('days')) { c.held = true; return; }
  for (const t of TABLES) {
    const batch: { key: string; stamp: number; row: Row }[] = [];
    for (const d of dirty.filter((x) => x.table === t)) {
      const row = c.store.getRow(t, d.date, d.id);
      if (row) batch.push({ key: d.key, stamp: d.stamp, row }); else c.store.clean(d.key, d.stamp);
    }
    for (let i = 0; i < batch.length; i += BATCH) {
      const part = batch.slice(i, i + BATCH);
      const res = await call(c, 'PUT', `/api/data/rows/${t}`, { rows: part.map((x) => x.row) });
      if (res.ok) {
        const refused = new Map(refusals(res.json).map((x) => [x.id, x.reason]));
        for (const x of part) { const why = refused.get(x.row.id); if (why === undefined) c.store.clean(x.key, x.stamp); else c.store.reject(x.key, x.stamp, why); }
        c.pushed += part.length - refused.size;
      }
      else if (res.status === 413) { c.tooLarge = true; return; }
      else c.bad = true;
    }
  }
}
