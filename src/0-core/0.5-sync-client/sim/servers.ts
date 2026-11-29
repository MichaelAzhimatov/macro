// 0.5 sync-client — test support: the two servers the simulation can talk to, behind one async door
import { createServer, type Reply } from './fake-server';

export interface SimServer {
  handle(method: string, url: string, headers: Headers, body?: string): Promise<Reply>;
  /** The coach writes a list on the server itself. */
  putList(name: string, items: unknown[]): Promise<void>;
  /** Everything stored, by row key ("day:2030-03-01", "foods", "targets", "list:review"). */
  rows(): Promise<Map<string, { body: unknown }>>;
  /** The real database, when there is one (the connector's tools need it). */
  db?: unknown;
}

/** My own model of the 0.4 contract: quick, and the one the unit tests use. */
export function fakeServer(strict = true): SimServer {
  const s = createServer(strict);
  return {
    handle: async (m, u, h, b) => s.handle(m, u, h, b),
    putList: async (name, items) => { s.put(`list:${name}`, items); },
    rows: async () => new Map<string, { body: unknown }>([...s.rows, ...s.allRows().map(([table, row]) => [`rows:${table}:${row.id}`, { body: row }] as const)]),
  };
}
