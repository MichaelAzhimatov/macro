// 5.1 integration — the real 0.4 handler over node:sqlite, as a server the simulation can talk to
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { handle, nodeDb, getRow, putRow, rowsSince, type Db } from '../../src/0-core/0.4-sync-server';
import { TABLES } from '../../src/0-core/0.2-storage-sync';
import { validateReviewItems } from '../../src/3-progress/3.4-review-items';
import { validateHealth } from '../../src/3-progress/3.5-health';
import { validateActions } from '../../src/3-progress/3.6-action-items';
import { TOKEN } from '../../src/0-core/0.5-sync-client/sim/fake-server';
import type { SimServer } from '../../src/0-core/0.5-sync-client/sim/servers';

const schema = readFileSync(join(__dirname, '../../src/0-core/0.4-sync-server/schema.sql'), 'utf8');
const lists = { review: validateReviewItems, health: validateHealth, actions: validateActions };

/** The real 0.4 handler over node:sqlite, with the rate limit shimmed wide open. */
export function realServer(): SimServer & { db: Db; close: () => void } {
  const raw = new DatabaseSync(':memory:');
  raw.exec(schema);
  const db = nodeDb(raw);
  const env = { OWNER_TOKEN: TOKEN, RL_AUTH: { limit: async () => ({ success: true }) } };
  return {
    db,
    close: () => raw.close(),   // node:sqlite memory is freed only on close; a deep run makes a thousand of these
    async handle(method, url, headers, body) {
      const h = new Headers(headers);
      h.set('cf-connecting-ip', '203.0.113.7');
      const res = await handle(new Request(url, { method, headers: h, body: method === 'GET' ? undefined : body }), db, env, lists);
      return { status: res.status, json: await res.json() };
    },
    async putList(name, items) { await putRow(db, 'list', name, items, (await getRow(db, 'list', name))?.updated_at ?? null); },
    async rows() {
      const out = new Map<string, { body: unknown }>();
      for (const t of TABLES) {   // every row of every table, as the fake server reports them
        for (let since = 0, more = true; more;) {
          const page = await rowsSince(db, t, since, 500);
          for (const r of page.rows) out.set(`rows:${t}:${r.id}`, { body: r });
          since = page.seq; more = page.more;
        }
      }
      for (const [kind, key, name] of [['foods', '', 'foods'], ['targets', '', 'targets'], ['list', 'review', 'list:review']] as const) {
        const row = await getRow(db, kind, key);
        if (row) out.set(name, { body: row.value });
      }
      return out;
    },
  };
}
