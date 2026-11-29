// 0.5 sync-client — test support: a fake fetch over the 0.4 contract that answers at once, and a fake phone
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Meal, Targets } from '../0.1-data-model';
import { BASE, TOKEN, createServer } from './sim/fake-server';

export { TOKEN, BASE };
export const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };
export const meal = (id: string, name = id, at: string | null = '08:00', cal = 100): Meal => ({ id, rev: 0, at, name, ...ZERO, cal, q: 100 });
export const day = (date: string, over: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...over });
export const listOk = (raw: unknown) => ({ items: Array.isArray(raw) ? raw : [], errors: [] as string[] });

export function server(opts: { offline?: boolean; status?: number; strict?: boolean } = {}) {
  const core = createServer(opts.strict ?? true);
  const calls: { method: string; path: string; headers: Headers; body?: string }[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url), method = init.method ?? 'GET', headers = new Headers(init.headers);
    calls.push({ method, path: u.pathname + u.search, headers, body: init.body as string | undefined });
    if (opts.offline) throw new TypeError('network down');
    if (opts.status) return new Response('{}', { status: opts.status });
    const r = core.handle(method, url, headers, init.body as string | undefined);
    return new Response(JSON.stringify(r.json), { status: r.status });
  };
  return { rows: core.rows, put: core.put, putRows: core.putRows, forceRows: core.forceRows, allRows: core.allRows, calls, fetch: fetch as unknown as typeof globalThis.fetch };
}

export function phone(srv: ReturnType<typeof server>, token = TOKEN, now = () => new Date('2030-01-11T00:00:00Z')) {
  const store = localStore(memoryBackend());
  return { store, client: syncClient({ baseUrl: BASE, token, store, fetch: srv.fetch, lists: { review: listOk }, now }) };
}
