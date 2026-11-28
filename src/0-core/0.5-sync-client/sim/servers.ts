// 0.5 sync-client — test support: the two servers the simulation can talk to, behind one async door
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { handle, nodeDb, getDays, getRow, putRow, type Db } from '../../0.4-sync-server';
import { validateReviewItems } from '../../../3-progress/3.4-review-items';
import { validateHealth } from '../../../3-progress/3.5-health';
import { validateActions } from '../../../3-progress/3.6-action-items';
import { TOKEN, createServer, type Reply } from './fake-server';

export interface SimServer {
  handle(method: string, url: string, headers: Headers, body?: string): Promise<Reply>;
  /** The coach writes a list on the server itself. */
  putList(name: string, items: unknown[]): Promise<void>;
  /** Everything stored, by row key ("day:2030-03-01", "foods", "targets", "list:review"). */
  rows(): Promise<Map<string, { body: unknown }>>;
  /** The real database, when there is one (the connector's tools need it). */
  db?: Db;
}

/** My own model of the 0.4 contract: quick, and the one the unit tests use. */
export function fakeServer(strict = true): SimServer {
  const s = createServer(strict);
  return {
    handle: async (m, u, h, b) => s.handle(m, u, h, b),
    putList: async (name, items) => { s.put(`list:${name}`, items); },
    rows: async () => s.rows,
  };
}

const schema = readFileSync(join(__dirname, '../../0.4-sync-server/schema.sql'), 'utf8');
const lists = { review: validateReviewItems, health: validateHealth, actions: validateActions };

/** The real 0.4 handler over node:sqlite, with the rate limit shimmed wide open. */
export function realServer(): SimServer {
  const raw = new DatabaseSync(':memory:');
  raw.exec(schema);
  const db = nodeDb(raw);
  const env = { OWNER_TOKEN: TOKEN, RL_AUTH: { limit: async () => ({ success: true }) } };
  return {
    db,
    async handle(method, url, headers, body) {
      const h = new Headers(headers);
      h.set('cf-connecting-ip', '203.0.113.7');
      const res = await handle(new Request(url, { method, headers: h, body: method === 'GET' ? undefined : body }), db, env, lists);
      return { status: res.status, json: await res.json() };
    },
    async putList(name, items) { await putRow(db, 'list', name, items, (await getRow(db, 'list', name))?.updated_at ?? null); },
    async rows() {
      const out = new Map<string, { body: unknown }>();
      for (const d of (await getDays(db)).value as { date: string }[]) out.set(`day:${d.date}`, { body: d });
      for (const [kind, key, name] of [['foods', '', 'foods'], ['targets', '', 'targets'], ['list', 'review', 'list:review']] as const) {
        const row = await getRow(db, kind, key);
        if (row) out.set(name, { body: row.value });
      }
      return out;
    },
  };
}
