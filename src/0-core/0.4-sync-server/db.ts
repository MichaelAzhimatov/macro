// 0.4 sync-server — the one async database door, so the same code runs on node:sqlite (tests, build) and Cloudflare D1
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';

export interface Db {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

export const nodeDb = (db: DatabaseSync): Db => ({
  all: async <T>(sql: string, params: unknown[] = []) => db.prepare(sql).all(...(params as SQLInputValue[])) as T[],
});

/** The slice of Cloudflare's D1Database we use (declared here so we need no dependency). */
export interface D1Like { prepare(sql: string): { bind(...v: unknown[]): { all(): Promise<{ results: unknown[] }> } } }

export const d1Db = (d1: D1Like): Db => ({
  all: async <T>(sql: string, params: unknown[] = []) => (await d1.prepare(sql).bind(...params).all()).results as T[],
});
