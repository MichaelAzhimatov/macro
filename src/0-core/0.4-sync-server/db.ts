// 0.4 sync-server — the one async database door, so the same code runs on node:sqlite (tests, build) and Cloudflare D1
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';

export type Statement = [sql: string, params?: unknown[]];
export interface Db {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Statements that succeed or fail together (one transaction); the rows each returned, in order. */
  batch(statements: Statement[]): Promise<unknown[][]>;
}

export const nodeDb = (db: DatabaseSync): Db => ({
  all: async <T>(sql: string, params: unknown[] = []) => db.prepare(sql).all(...(params as SQLInputValue[])) as T[],
  batch: async (statements) => {   // synchronous inside, so nothing else on this connection runs between BEGIN and COMMIT
    db.exec('BEGIN');
    try {
      const out = statements.map(([sql, params = []]) => db.prepare(sql).all(...(params as SQLInputValue[])) as unknown[]);
      db.exec('COMMIT');
      return out;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  },
});

/** The slice of Cloudflare's D1Database we use (declared here so we need no dependency). */
interface Bound { all(): Promise<{ results: unknown[] }> }
export interface D1Like { prepare(sql: string): { bind(...v: unknown[]): Bound }; batch(statements: Bound[]): Promise<{ results: unknown[] }[]> }

export const d1Db = (d1: D1Like): Db => ({
  all: async <T>(sql: string, params: unknown[] = []) => (await d1.prepare(sql).bind(...params).all()).results as T[],
  batch: async (statements) => (await d1.batch(statements.map(([sql, params = []]) => d1.prepare(sql).bind(...params)))).map((r) => r.results),
});
