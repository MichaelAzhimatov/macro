// 4.1.1 usda-api — handler routes, validation, CORS, and the D1 export, against the fixture database
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { buildUsda, nodeDb, searchUsda, type Db } from '../index';
import { exportD1, handle } from './index';

const fx = join(__dirname, '..', 'fixtures');
let raw: DatabaseSync;
let db: Db;
const dir = mkdtempSync(join(tmpdir(), 'usda-api-'));
beforeAll(async () => {
  await buildUsda({ branded: join(fx, 'branded'), sr: join(fx, 'sr'), foundation: join(fx, 'foundation.json'),
    releases: { branded: '2026-10-29', foundation: '2026-10-29', sr: '2018-04-01' } }, join(dir, 'u.sqlite'));
  raw = new DatabaseSync(join(dir, 'u.sqlite'));
  db = nodeDb(raw);
});

const get = (path: string, init?: RequestInit) => handle(new Request(`https://x.test${path}`, init), db, { origin: 'https://app.test' });
const json = async (r: Response) => r.json() as Promise<any>;

it('searches with defaults and a limit', async () => {
  const r = await get('/search?q=chobani%20greek');
  expect(r.status).toBe(200);
  expect(r.headers.get('cache-control')).toBe('public, max-age=86400');
  expect((await json(r)).map((x: { fdc_id: number }) => x.fdc_id)).toEqual([2]);
  expect(await json(await get('/search?q=chicken&limit=1'))).toHaveLength(1);
});

it('rejects bad search input with 400', async () => {
  for (const p of ['/search', '/search?q=', '/search?q=' + 'a'.repeat(101), '/search?q=milk&limit=0', '/search?q=milk&limit=26', '/search?q=milk&limit=x'])
    expect((await get(p)).status, p).toBe(400);
});

it('serves one food by fdc_id, 404 when unknown, 400 when malformed', async () => {
  expect(await json(await get('/food/2'))).toMatchObject({ name: 'CHOBANI GREEK YOGURT PLAIN NONFAT', brand: 'Chobani' });
  expect((await get('/food/999999')).status).toBe(404);
  expect((await get('/food/abc')).status).toBe(400);
});

it('finds a barcode exactly or across UPC-A / EAN-13 / GTIN-14 forms', async () => {
  for (const code of ['00012345678905', '12345678905', '012345678905', '0012345678905'])
    expect((await json(await get(`/barcode/${code}`))).fdc_id, code).toBe(2);
  expect((await get('/barcode/99999999')).status).toBe(404);
  expect((await get('/barcode/12ab')).status).toBe(400);
});

it('has no other routes and only GET; errors are never cached', async () => {
  expect((await get('/admin')).status).toBe(404);
  const post = await get('/search?q=milk', { method: 'POST' });
  expect(post.status).toBe(405);
  expect(post.headers.get('cache-control')).toBe('no-store');
  expect((await get('/food/999999')).headers.get('cache-control')).toBe('no-store');
  expect((await get('/search?q=milk', { headers: { origin: 'https://evil.test' } })).headers.get('vary')).toBe('origin');
});

it('allows only the configured origin, never *', async () => {
  const ok = await get('/search?q=milk', { headers: { origin: 'https://app.test' } });
  expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.test');
  const other = await get('/search?q=milk', { headers: { origin: 'https://evil.test' } });
  expect(other.headers.get('access-control-allow-origin')).toBeNull();
  const pre = await get('/search', { method: 'OPTIONS', headers: { origin: 'https://app.test' } });
  expect(pre.status).toBe(204);
  expect(pre.headers.get('access-control-allow-methods')).toBe('GET');
});

it('exports D1 batches under the byte limits that rebuild an identical database', async () => {
  const out = join(dir, 'd1');
  // pad five rows with multi-byte text so the rows together far exceed one statement and one file
  raw.exec(`update usda_foods set category = '${'é'.repeat(20_000)}' where fdc_id in (select fdc_id from usda_foods order by fdc_id limit 5)`);
  const files = exportD1(raw, out, 150_000);
  expect(files.length).toBeGreaterThan(1);
  expect(readdirSync(out).sort()).toEqual(files.map((f) => f.split('/').pop()!).sort());
  const copy = new DatabaseSync(':memory:');
  let maxStmt = 0;
  for (const f of files) {
    const sql = readFileSync(f, 'utf8');
    for (const stmt of sql.split(/;\n(?=INSERT|CREATE)/)) maxStmt = Math.max(maxStmt, Buffer.byteLength(stmt) + 2);
    copy.exec(sql);
  }
  expect(maxStmt).toBeLessThanOrEqual(90_000);
  const all = 'select * from usda_foods order by fdc_id';
  expect(copy.prepare(all).all()).toEqual(raw.prepare(all).all());
  for (const q of ['chobani greek', 'whole milk', 'creme fraiche'])
    expect(await searchUsda(nodeDb(copy), q)).toEqual(await searchUsda(db, q));
});
