// 4.1.1 usda-api — fetch handler: GET /search, /food/:id, /barcode/:code (runs on Cloudflare Workers)
import { searchUsda, type UsdaRow } from '../search';
import type { Db } from '../db';

export interface ApiConfig { origin?: string }

/** JSON response; errors are never cached. */
const reply = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers, ...(status >= 400 ? { 'cache-control': 'no-store' } : {}) } });
const bad = (error: string, headers: Record<string, string>) => reply({ error }, 400, headers);

/** The exact code, then UPC-A / EAN-13 / GTIN-14 spellings of it (zeros stripped or padded). */
export function barcodeForms(code: string): string[] {
  const bare = code.replace(/^0+/, '');
  return [...new Set([code, bare, ...[12, 13, 14].map((n) => bare.padStart(n, '0'))])];
}

export async function handle(request: Request, db: Db, config: ApiConfig = {}): Promise<Response> {
  const origin = request.headers.get('origin');
  const cors: Record<string, string> = config.origin && origin === config.origin
    ? { 'access-control-allow-origin': origin, vary: 'origin' } : { vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET' } });
  if (request.method !== 'GET') return reply({ error: 'method not allowed' }, 405, { ...cors, allow: 'GET, OPTIONS' });
  const headers = { ...cors, 'cache-control': 'public, max-age=86400' };
  const url = new URL(request.url);
  const [, route, arg] = url.pathname.split('/');

  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') ?? '').trim();
    const lim = url.searchParams.get('limit') ?? '10';
    if (!q || q.length > 100) return bad('q must be 1-100 characters', headers);
    if (!/^\d{1,2}$/.test(lim) || +lim < 1 || +lim > 25) return bad('limit must be 1-25', headers);
    return reply(await searchUsda(db, q, +lim), 200, headers);
  }
  const found = (r: UsdaRow | undefined) => (r ? reply(r, 200, headers) : reply({ error: 'not found' }, 404, headers));
  if (route === 'food' && arg !== undefined && !url.pathname.split('/')[3]) {
    if (!/^\d{1,10}$/.test(arg)) return bad('fdc_id must be a number', headers);
    return found((await db.all<UsdaRow>('select * from usda_foods where fdc_id = ?', [+arg]))[0]);
  }
  if (route === 'barcode' && arg !== undefined && !url.pathname.split('/')[3]) {
    if (!/^\d{6,14}$/.test(arg)) return bad('code must be 6-14 digits', headers);
    const forms = barcodeForms(arg);
    const rows = await db.all<UsdaRow>(`select * from usda_foods where barcode in (${forms.map(() => '?').join(',')})`, forms);
    return found(forms.map((f) => rows.find((r) => r.barcode === f)).find(Boolean));
  }
  return reply({ error: 'not found' }, 404, headers);
}
