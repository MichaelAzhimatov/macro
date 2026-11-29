// 0.4 sync-server — throw-away probe: checks on the real D1 that the row merge's three batch assumptions hold (POST /api/data/_probe, PROBE=1)
import type { Db, Statement } from './db';

export interface Check { pass: boolean; note: string }
export interface ProbeResult { pass: boolean; rollback: Check; returning: Check; counter: Check }

const one = async (name: string, f: () => Promise<Check>): Promise<Check> => { try { return await f(); } catch (e) { return { pass: false, note: `${name} threw: ${(e as Error).message}` }; } };
const verdict = (pass: boolean, good: string, bad: string): Check => ({ pass, note: pass ? good : bad });

/** Runs the three checks on throw-away tables with random names, and always drops them. Needs only `Db`, so it runs the same on node:sqlite and D1. */
export async function runProbe(db: Db): Promise<ProbeResult> {
  const s = crypto.randomUUID().replace(/-/g, '').slice(0, 12), a = `probe_a_${s}`, b = `probe_b_${s}`, c = `probe_c_${s}`, w = `probe_w_${s}`;
  const run = (sql: string, p?: unknown[]) => db.all(sql, p);
  try {
    const rollback = await one('rollback', async () => {
      await run(`create table ${a} (id text primary key)`);
      let failed = false;
      await db.batch([[`insert into ${a} values ('x')`], [`insert into ${a} values ('x')`]]).catch(() => { failed = true; });
      const n = ((await run(`select count(*) c from ${a}`))[0] as { c: number }).c;
      return verdict(failed && n === 0, 'a failing statement rolled the whole batch back', `batch failed=${failed}, rows left=${n}: statements commit one by one, do not deploy`);
    });
    const returning = await one('returning', async () => {
      await run(`create table ${b} (id text primary key, v int)`);
      const st: Statement[] = [[`insert into ${b} values ('a', 1)`], [`insert into ${b} values ('a', 2) on conflict (id) do nothing returning id`], [`update ${b} set v = 9 where id = 'zzz' returning id`], [`insert into ${b} values ('c', 3) on conflict (id) do nothing returning id`]];
      const r = await db.batch(st);
      const [conflict, nomatch, fresh] = [r[1]?.length, r[2]?.length, r[3]?.length];
      return verdict(conflict === 0 && nomatch === 0 && fresh === 1, 'RETURNING is empty on a conflict and when nothing matched, and has the row on a real insert', `returned rows: conflict=${conflict}, no match=${nomatch}, fresh insert=${fresh} (want 0, 0, 1)`);
    });
    const counter = await one('counter', async () => {
      await run(`create table ${c} (user text primary key, seq int)`);
      await run(`create table ${w} (id text primary key, seq int)`);
      for (const id of ['a', 'b']) await db.batch([[`insert into ${c} (user, seq) values ('u', 1) on conflict (user) do update set seq = seq + 1`], [`insert into ${w} values (?, (select seq from ${c} where user = 'u'))`, [id]]]);
      const got = await run(`select id, seq from ${w} order by id`) as { id: string; seq: number }[];
      return verdict(got.length === 2 && got[0]!.seq === 1 && got[1]!.seq === 2, 'the subquery sees the bump made earlier in the same batch', `seq for a, b = ${got.map((g) => g.seq)} (want 1, 2)`);
    });
    return { pass: rollback.pass && returning.pass && counter.pass, rollback, returning, counter };
  } finally {
    for (const t of [a, b, c, w]) await run(`drop table if exists ${t}`).catch(() => undefined);
  }
}
