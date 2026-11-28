// 0.5 sync-client — test support: a fake fetch that follows the 0.4 contract over an in-memory map, and a fake phone
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Meal, Targets } from '../0.1-data-model';

export const TOKEN = 'secret-token-123';
export const BASE = 'https://sync.example.test';
export const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };
export const meal = (name: string, at: string | null = '08:00', cal = 100): Meal => ({ at, name, ...ZERO, cal, q: 100 });
export const day = (date: string, over: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...over });
export const listOk = (raw: unknown) => ({ items: Array.isArray(raw) ? raw : [], errors: [] as string[] });

/** A server: kind:key -> {body, updated_at}; a clock that ticks one second per write. */
export function server(opts: { offline?: boolean; status?: number } = {}) {
  const rows = new Map<string, { body: unknown; updated_at: string }>();
  let t = Date.parse('2030-01-10T00:00:00Z');
  const calls: { method: string; path: string; auth: string | null }[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const auth = new Headers(init.headers).get('authorization');
    calls.push({ method, path: u.pathname + u.search, auth });
    if (opts.offline) throw new TypeError('network down');
    if (auth !== `Bearer ${TOKEN}`) return new Response('{}', { status: 401 });
    if (opts.status) return new Response('{}', { status: opts.status });
    const seg = u.pathname.replace('/api/data/', '').split('/');
    const key = seg[0] === 'days' && seg[1] ? `day:${seg[1]}` : seg[0] === 'lists' ? `list:${seg[1]}` : seg[0]!;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (seg[0] === 'days' && !seg[1]) {
      const from = u.searchParams.get('from') ?? '';
      const days = [...rows].filter(([k]) => k.startsWith('day:') && k.slice(4) >= from).map(([, r]) => r.body);
      return json({ updated_at: null, value: days });
    }
    if (method === 'GET') { const r = rows.get(key); return r ? json({ updated_at: r.updated_at, value: r.body }) : json({ error: 'not found' }, 404); }
    if (method === 'DELETE') { rows.delete(key); return json({ deleted: key }); }
    const updated_at = new Date((t += 1000)).toISOString();
    rows.set(key, { body: JSON.parse(String(init.body)), updated_at });
    return json({ updated_at, warnings: [] });
  };
  return { rows, calls, fetch: fetch as unknown as typeof globalThis.fetch,
    put: (key: string, body: unknown) => rows.set(key, { body, updated_at: new Date((t += 1000)).toISOString() }) };
}

/** The phone's clock ticks 1 ms per reading, starts after every server write, and `at()` moves it. */
export function phone(srv: ReturnType<typeof server>, token = TOKEN) {
  let ms = Date.parse('2030-01-12T00:00:00Z');
  const clock = { at: (iso: string) => { ms = Date.parse(iso); } };
  const store = localStore(memoryBackend(), () => new Date(ms++).toISOString());
  const now = () => new Date('2030-01-11T00:00:00Z');
  return { store, clock, client: syncClient({ baseUrl: BASE, token, store, fetch: srv.fetch, lists: { review: listOk }, now }) };
}

