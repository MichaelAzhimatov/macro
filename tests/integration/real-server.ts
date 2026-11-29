// 5.1 integration — the real 0.4 handler over node:sqlite, as a server the simulation can talk to
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { handle, nodeDb, getDays, getRow, putRow, type Db } from '../../src/0-core/0.4-sync-server';
import { validateReviewItems } from '../../src/3-progress/3.4-review-items';
import { validateContext, validateHealth, validateLabs } from '../../src/3-progress/3.5-health';
import { validateActions } from '../../src/3-progress/3.6-action-items';
import { TOKEN } from '../../src/0-core/0.5-sync-client/sim/fake-server';
import type { SimServer } from '../../src/0-core/0.5-sync-client/sim/servers';

const schema = readFileSync(join(__dirname, '../../src/0-core/0.4-sync-server/schema.sql'), 'utf8');
const lists = { review: validateReviewItems, health: validateHealth, actions: validateActions, labs: validateLabs, context: validateContext };   // the same lists the Worker serves (src/worker.ts)

/** The real 0.4 handler over node:sqlite, with the rate limit shimmed wide open. */
export function realServer(): SimServer & { db: Db } {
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
