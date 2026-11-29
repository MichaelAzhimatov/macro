// 4.2 open-food-facts — one product by barcode from the public Open Food Facts API, as a draft food per 100 g. Read-only, no key; fetch is injected.
import type { Macros, MicroKey, Micros } from '../../0-core/0.1-data-model';

export const OFF_NOTE = 'from Open Food Facts — check against the label';
export type Status = 'not-found' | 'offline' | 'server' | 'bad-input';
export interface OffDraft {
  code: string; name: string; brand: string | null; serving_g: number | null;
  per100: Record<keyof Macros, number | null>;   // null = Open Food Facts has no number: it stays unknown, never 0
  micros: Micros;                               // only the ones it reported
  note: string;
}
export type OffResult = { ok: true; draft: OffDraft } | { ok: false; status: Status; message: string };
export interface OffOptions { fetch?: typeof fetch; baseUrl?: string; timeoutMs?: number }

const MESSAGES: Record<Status, string> = {
  'not-found': 'Not in Open Food Facts.', offline: "Can't reach Open Food Facts right now.", server: 'Open Food Facts is having trouble.', 'bad-input': "That doesn't look like a barcode.",
};
const fail = (status: Status): OffResult => ({ ok: false, status, message: MESSAGES[status] });
const FIELDS = ['code', 'product_name', 'generic_name', 'brands', 'serving_quantity', 'nutriments'];
/** OFF's field per micro, and what its grams per 100 g are multiplied by to get our unit (µg, mg or g). */
const MICRO: Record<MicroKey, [field: string, factor: number]> = {
  vitA: ['vitamin-a', 1e6], vitC: ['vitamin-c', 1e3], vitD: ['vitamin-d', 1e6], vitE: ['vitamin-e', 1e3], vitK: ['vitamin-k', 1e6], b12: ['vitamin-b12', 1e6], folate: ['vitamin-b9', 1e6],
  iron: ['iron', 1e3], calcium: ['calcium', 1e3], magnesium: ['magnesium', 1e3], potassium: ['potassium', 1e3], zinc: ['zinc', 1e3], sodium: ['sodium', 1e3], omega3: ['omega-3-fat', 1],
};
const PLAIN = /^\d+(\.\d+)?$/;
/** A finite number >= 0 (or a plain decimal in text), else null. */
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && PLAIN.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const six = (x: number) => Number(x.toPrecision(6));
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The draft from an API reply, or null when it is not a product. */
export function toDraft(body: unknown, code: string): OffDraft | null {
  const b = body as { status?: unknown; product?: Record<string, unknown> } | null;
  const p = b?.product;
  if (typeof p !== 'object' || p === null || b?.status === 0) return null;
  const n = (typeof p.nutriments === 'object' && p.nutriments !== null ? p.nutriments : {}) as Record<string, unknown>;
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy_100g']) !== null ? six(num(n['energy_100g'])! / 4.184) : null);
  const per = (k: string) => num(n[`${k}_100g`]);
  const micros: Micros = {};
  for (const [key, [field, f]] of Object.entries(MICRO)) { const v = per(field); if (v !== null) micros[key as MicroKey] = six(v * f); }
  return {
    code, name: text(p.product_name) || text(p.generic_name), brand: text(p.brands).split(',')[0]?.trim() || null, serving_g: num(p.serving_quantity) || null,
    per100: { cal: kcal, protein: per('proteins'), carb: per('carbohydrates'), fat: per('fat'), sugar: per('sugars'), fiber: per('fiber') },
    micros, note: OFF_NOTE,
  };
}

/** Look one barcode up. Every failure is a friendly status; nothing is thrown. */
export async function lookupOff(code: string, { fetch: doFetch = (...a) => fetch(...a), baseUrl = 'https://world.openfoodfacts.org', timeoutMs = 8000 }: OffOptions = {}): Promise<OffResult> {
  if (!/^\d{8,14}$/.test(code)) return fail('bad-input');
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await doFetch(`${baseUrl}/api/v2/product/${code}.json?fields=${FIELDS.join(',')}`, { signal: abort.signal, headers: { accept: 'application/json', 'User-Agent': 'macro-app/1 (personal food log)' } });
    if (res.status === 404) return fail('not-found');
    if (!res.ok) return fail('server');
    const draft = toDraft(await res.json(), code);
    return draft ? { ok: true, draft } : fail('not-found');
  } catch (e) {
    return fail(e instanceof SyntaxError ? 'server' : 'offline');
  } finally { clearTimeout(timer); }
}
