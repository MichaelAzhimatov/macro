// 4.1.1 usda-api — dumps usda.sqlite as numbered SQL files that `wrangler d1 execute --file` can load
import type { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const lit = (v: unknown) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** Writes 001.sql, 002.sql … (each ≤ maxBytes, plus one row batch); returns their paths. */
export function exportD1(db: DatabaseSync, outDir: string, maxBytes = 40e6, rowsPerInsert = 500): string[] {
  mkdirSync(outDir, { recursive: true });
  const ddl = (name: string) => (db.prepare('select sql from sqlite_master where name = ?').get(name) as { sql: string }).sql;
  const cols = (db.prepare("select name from pragma_table_info('usda_foods')").all() as { name: string }[]).map((c) => c.name);
  const head = `${ddl('usda_foods')};\n${ddl('usda_foods_fts')};\n`;
  const files: string[] = [];
  let cur = head;
  const flush = (tail = '') => {
    const path = join(outDir, `${String(files.length + 1).padStart(3, '0')}.sql`);
    writeFileSync(path, cur + tail);
    files.push(path);
    cur = '';
  };
  let batch: string[] = [];
  const emit = () => {
    if (!batch.length) return;
    const stmt = `INSERT INTO usda_foods (${cols.join(', ')}) VALUES\n${batch.join(',\n')};\n`;
    if (cur.length + stmt.length > maxBytes && cur.length > head.length) flush();
    cur += stmt;
    batch = [];
  };
  for (const row of db.prepare('select * from usda_foods order by fdc_id').iterate()) {
    batch.push(`(${cols.map((c) => lit(row[c])).join(', ')})`);
    if (batch.length === rowsPerInsert) emit();
  }
  emit();
  flush("INSERT INTO usda_foods_fts(usda_foods_fts) VALUES('rebuild');\n");
  return files;
}
