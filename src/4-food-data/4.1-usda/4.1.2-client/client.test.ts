// 4.1.2 usda-client — the typed client against the real /api/usda contract (4.1.1's handler over a fixture database)
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { buildUsda, nodeDb, usdaHandle } from '../index';
import { toFood, usdaClient } from './index';

const fx = join(__dirname, '..', 'fixtures');
let api: (url: string | URL | Request) => Promise<Response>;
beforeAll(async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'usda-client-')), 'u.sqlite');
  await buildUsda({ branded: join(fx, 'branded'), sr: join(fx, 'sr'), foundation: join(fx, 'foundation.json'),
    releases: { branded: '2026-10-29', foundation: '2026-10-29', sr: '2018-04-01' } }, out);
  const db = nodeDb(new DatabaseSync(out));
  // what the Worker does: /api/usda/<route> goes to the handler as /<route>
  api = async (input) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (!url.pathname.startsWith('/api/usda/')) return new Response('{}', { status: 404 });
    return usdaHandle(new Request(new URL(url.pathname.slice('/api/usda'.length) + url.search, url)), db, {});
  };
});

const client = (fetchImpl: typeof fetch = api as typeof fetch) => usdaClient({ baseUrl: 'https://w.test/', fetch: fetchImpl });
const status = (code: number, body = '{}') => (async () => new Response(body, { status: code })) as unknown as typeof fetch;

it('searches and returns typed rows, ready for toFood', async () => {
  const r = await client().search('chobani greek');
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.value.map((x) => x.fdc_id)).toEqual([2]);
  expect(r.value[0]).toMatchObject({ brand: 'Chobani', barcode: '00012345678905', serving_g: 170, cal: 59, protein: 10 });
  const { food, missing } = toFood(r.value[0]!, 'chobani greek');
  expect(food.macros.cal).toBeCloseTo(0.59);
  expect(missing).toEqual(['fiber']);
});

it('finds a barcode, in any zero-padded form', async () => {
  const r = await client().byBarcode('12345678905');
  expect(r.ok && r.value.fdc_id).toBe(2);
});

it('turns every failure into a friendly status', async () => {
  expect(await client().byBarcode('99999999')).toMatchObject({ ok: false, status: 'not-found' });
  expect(await client(async () => { throw new TypeError('Failed to fetch'); }).search('milk')).toMatchObject({ ok: false, status: 'offline', message: expect.stringMatching(/offline|connection/i) });
  expect(await client(status(429)).search('milk')).toMatchObject({ ok: false, status: 'rate-limited' });
  expect(await client(status(500)).search('milk')).toMatchObject({ ok: false, status: 'server' });
  expect(await client(status(400)).search('milk')).toMatchObject({ ok: false, status: 'bad-input' });
  expect(await client(status(200, 'not json')).search('milk')).toMatchObject({ ok: false, status: 'server' });
  expect(await client(status(200, '{"rows":1}')).search('milk')).toMatchObject({ ok: false, status: 'server' });
});

it('never trusts the body: bad rows are dropped, not shown', async () => {
  const good = { fdc_id: 1, name: 'x', brand: null, barcode: null, dataset: 'sr_legacy', category: null, serving_g: null, serving_text: null, usda_date: '2018-04-01', cal: 1, protein: 1, carb: null, fat: null, sugar: null, fiber: null, kind: 'generic' };
  const r = await client(status(200, JSON.stringify([good, { ...good, cal: 'lots' }, { ...good, name: 5 }, null, 'x'])) ).search('x');
  expect(r.ok && r.value).toEqual([good]);
});

it('checks input before it asks the network', async () => {
  let calls = 0;
  const counting = (async () => { calls++; return new Response('[]'); }) as unknown as typeof fetch;
  expect(await client(counting).search('   ')).toMatchObject({ ok: false, status: 'bad-input' });
  expect(await client(counting).search('x'.repeat(101))).toMatchObject({ ok: false, status: 'bad-input' });
  expect(await client(counting).byBarcode('12ab')).toMatchObject({ ok: false, status: 'bad-input' });
  expect(calls).toBe(0);
});

it('asks for the right URL, trims the base and caps the limit', async () => {
  const urls: string[] = [];
  const spy = (async (u: string) => { urls.push(u); return new Response('[]'); }) as unknown as typeof fetch;
  await client(spy).search('whole milk', 99);
  expect(urls[0]).toBe('https://w.test/api/usda/search?q=whole+milk&limit=25');
});

it('gives up after the timeout and says offline', async () => {
  const hang = ((_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch;
  expect(await usdaClient({ baseUrl: 'https://w.test', fetch: hang, timeoutMs: 20 }).search('milk')).toMatchObject({ ok: false, status: 'offline' });
});
