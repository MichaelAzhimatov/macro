// 4.1.1 usda-api — dumps usda.sqlite as numbered SQL files that `wrangler d1 execute --file` can load
import type { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const lit = (v: unknown) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const bytes = (s: string) => Buffer.byteLength(s);
/** D1 refuses a single statement over 100 KB. */
export const MAX_STATEMENT = 90_000;

/** Writes 001.sql, 002.sql … (each ≤ maxBytes, measured in bytes, plus at most one statement); returns their paths. */
export function exportD1(db: DatabaseSync, outDir: string, maxBytes = 40e6, maxStatement = MAX_STATEMENT): string[] {
  mkdirSync(outDir, { recursive: true });
  const ddl = (name: string) => (db.prepare('select sql from sqlite_master where name = ?').get(name) as { sql: string }).sql;
  const cols = (db.prepare("select name from pragma_table_info('usda_foods')").all() as { name: string }[]).map((c) => c.name);
  const head = `${ddl('usda_foods')};\n${ddl('usda_foods_fts')};\n`;
  const insert = `INSERT INTO usda_foods (${cols.join(', ')}) VALUES\n`;
  const files: string[] = [];
  let cur: string[] = [head];
  let curBytes = bytes(head);
  const flush = (tail = '') => {
    const path = join(outDir, `${String(files.length + 1).padStart(3, '0')}.sql`);
    writeFileSync(path, cur.join('') + tail);
    files.push(path);
    cur = [];
    curBytes = 0;
  };
  let rows: string[] = [];
  let stmtBytes = 0; // bytes the statement would have, counting `;\n`
  const emit = () => {
    if (!rows.length) return;
    const stmt = `${insert}${rows.join(',\n')};\n`;
    if (cur.length && curBytes + bytes(stmt) > maxBytes) flush();
    cur.push(stmt);
    curBytes += bytes(stmt);
    rows = [];
    stmtBytes = 0;
  };
  for (const row of db.prepare('select * from usda_foods order by fdc_id').iterate()) {
    const r = `(${cols.map((c) => lit(row[c])).join(', ')})`;
    const add = bytes(r) + 2;
    if (rows.length && bytes(insert) + stmtBytes + add + 2 > maxStatement) emit();
    rows.push(r);
    stmtBytes += add;
  }
  emit();
  flush("INSERT INTO usda_foods_fts(usda_foods_fts) VALUES('rebuild');\n");
  return files;
}
