// 0.3 import-export — shared validation helpers for untrusted lists (coach items, imports)
type Obj = Record<string, unknown>;

export function asObj(r: unknown): Obj {
  if (typeof r !== 'object' || r === null || Array.isArray(r)) throw new Error('not an object');
  return r as Obj;
}
export function text(o: Obj, k: string): string {
  if (typeof o[k] !== 'string' || o[k] === '') throw new Error(`${k} must be non-empty text`);
  return o[k] as string;
}
/** Optional text: missing/null becomes `fallback`; a wrong type is an error. */
export function optText<F extends string | undefined>(o: Obj, k: string, fallback: F): string | F {
  if (o[k] === undefined || o[k] === null) return fallback;
  if (typeof o[k] !== 'string') throw new Error(`${k} must be text`);
  return o[k] as string;
}
/** True for a real calendar date written YYYY-MM-DD (round-trips through Date, so 2030-02-31 fails). */
export function isValidIso(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + 'T00:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}
export function isoDate(o: Obj, k: string, optional = false): string | undefined {
  const v = o[k];
  if (optional && (v === undefined || v === null)) return undefined;
  if (!isValidIso(v)) throw new Error(`${k} must be YYYY-MM-DD`);
  return v;
}
export function oneOf<T extends string>(o: Obj, k: string, allowed: readonly T[]): T {
  if (!allowed.includes(o[k] as T)) throw new Error(`${k} must be one of ${allowed.join('/')}`);
  return o[k] as T;
}

/** Accepts an array or `{items:[...]}`; each row goes through rowCheck, which throws on a bad row.
 *  Bad rows (and repeated ids) become errors; good rows survive. */
export function validateList<T extends { id?: string }>(
  raw: unknown,
  rowCheck: (row: unknown) => T,
): { items: T[]; errors: string[] } {
  const rows = Array.isArray(raw) ? raw : asObjSafe(raw)?.items;
  if (!Array.isArray(rows)) return { items: [], errors: ['no list of items found'] };
  const items: T[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const label = typeof (row as Obj | null)?.id === 'string' ? String((row as Obj).id) : `item #${i + 1}`;
    try {
      const item = rowCheck(row);
      if (item.id !== undefined && seen.has(item.id)) throw new Error('duplicate id');
      if (item.id !== undefined) seen.add(item.id);
      items.push(item);
    } catch (e) { errors.push(`${label}: ${(e as Error).message}`); }
  });
  return { items, errors };
}
function asObjSafe(r: unknown): Obj | null { try { return asObj(r); } catch { return null; } }
