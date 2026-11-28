// 4.1.2 usda-client — a small typed fetch client for the public /api/usda routes; every failure becomes a friendly status
import type { UsdaRow } from '../search';

export type Status = 'offline' | 'not-found' | 'bad-input' | 'rate-limited' | 'server';
export type UsdaResult<T> = { ok: true; value: T } | { ok: false; status: Status; message: string };
export interface UsdaClient {
  search(q: string, limit?: number): Promise<UsdaResult<UsdaRow[]>>;
  byBarcode(code: string): Promise<UsdaResult<UsdaRow>>;
}
export interface ClientOptions { baseUrl: string; fetch?: typeof fetch; timeoutMs?: number }

const MESSAGES: Record<Status, string> = {
  offline: "Can't reach USDA right now. Check your connection and try again.",
  'not-found': 'Nothing found.',
  'bad-input': "That doesn't look like something to search for.",
  'rate-limited': 'Too many searches. Wait a minute and try again.',
  server: 'The USDA service is having trouble. Try again in a bit.',
};
const fail = (status: Status): UsdaResult<never> => ({ ok: false, status, message: MESSAGES[status] });
const STATUS_OF = (code: number): Status => (code === 404 ? 'not-found' : code === 400 ? 'bad-input' : code === 429 ? 'rate-limited' : 'server');

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown) => v === null || num(v);
const textOrNull = (v: unknown) => v === null || typeof v === 'string';

/** A row exactly as the API promises, or null: nothing else is ever shown to the user. */
function asRow(x: unknown): UsdaRow | null {
  const r = x as Record<string, unknown> | null;
  if (typeof r !== 'object' || r === null) return null;
  const ok = Number.isInteger(r.fdc_id) && typeof r.name === 'string' && typeof r.dataset === 'string' && typeof r.usda_date === 'string'
    && textOrNull(r.brand) && textOrNull(r.barcode) && textOrNull(r.category) && textOrNull(r.serving_text)
    && num(r.cal) && num(r.protein) && ['carb', 'fat', 'sugar', 'fiber', 'serving_g'].every((k) => numOrNull(r[k]))
    && (r.kind === 'branded' || r.kind === 'generic');
  return ok ? (r as unknown as UsdaRow) : null;
}

export function usdaClient({ baseUrl, fetch: doFetch = (...a) => fetch(...a), timeoutMs = 8000 }: ClientOptions): UsdaClient {
  const root = `${baseUrl.replace(/\/+$/, '')}/api/usda`;

  async function get<T>(path: string, read: (body: unknown) => T | null): Promise<UsdaResult<T>> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const res = await doFetch(`${root}${path}`, { signal: abort.signal, headers: { accept: 'application/json' } });
      if (!res.ok) return fail(STATUS_OF(res.status));
      const value = read(await res.json());
      return value === null ? fail('server') : { ok: true, value };
    } catch (e) {
      return fail(e instanceof SyntaxError ? 'server' : 'offline'); // unreadable JSON is the server's fault; anything else is the network
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    search(q, limit = 10) {
      const text = q.trim();
      if (!text || text.length > 100) return Promise.resolve(fail('bad-input'));
      const n = Math.min(25, Math.max(1, Math.trunc(limit) || 10));
      return get(`/search?${new URLSearchParams({ q: text, limit: String(n) })}`, (b) => (Array.isArray(b) ? b.map(asRow).filter((r): r is UsdaRow => r !== null) : null));
    },
    byBarcode(code) {
      return /^\d{6,14}$/.test(code) ? get(`/barcode/${code}`, asRow) : Promise.resolve(fail('bad-input'));
    },
  };
}
