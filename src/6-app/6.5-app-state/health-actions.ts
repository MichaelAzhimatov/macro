// 6.5 app-state — Health: add, close and remove entries and lab results, and the small context (latitude, diet) the vitamin lines use
import type { Store } from '../../0-core/0.2-storage-sync/index';
import type { HealthContext } from '../../1-nutrition/1.8-nutrient-gaps/index';
import { validateHealth, validateLabs, type HealthEntry, type LabResult } from '../../3-progress/3.5-health/index';
import { STORAGE_FULL } from './days';

/** The stored context: one object with an optional latitude (-90 to 90) and an optional vegan flag. */
export function validateContext(raw: unknown): { items: HealthContext[]; errors: string[] } {
  const o = Array.isArray(raw) ? raw[0] : undefined;
  if (o === undefined) return { items: [], errors: [] };
  const c = o as Record<string, unknown>;
  const bad = (c.latitude !== undefined && !(typeof c.latitude === 'number' && c.latitude >= -90 && c.latitude <= 90)) || (c.vegan !== undefined && typeof c.vegan !== 'boolean');
  return bad || typeof o !== 'object' || o === null
    ? { items: [], errors: ['context: latitude must be -90 to 90 and vegan true or false'] }
    : { items: [{ ...(typeof c.latitude === 'number' ? { latitude: c.latitude } : {}), ...(c.vegan === true ? { vegan: true } : {}) }], errors: [] };
}

/** A new id from the clock and the text; if it is taken (a clock that did not move), a counter is added. */
const makeId = (prefix: string, at: Date, text: string, taken: { id: string }[]) => {
  let h = 5381;
  for (const ch of text) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  const base = `${prefix}-${at.getTime().toString(36)}-${(h >>> 0).toString(36)}`;
  let id = base;
  for (let n = 2; taken.some((t) => t.id === id); n++) id = `${base}-${n}`;
  return id;
};

type Result = { error: string | null };

/** Every action re-reads its list from the store first, checks the whole list, saves only if it is clean, and calls `changed` so the app shows it. */
export function healthActions(store: Store, now: () => Date, changed: () => void) {
  const write = <T>(name: string, next: T[], v: (raw: unknown) => { items: T[]; errors: string[] }): Result => {
    const r = v(next);
    if (r.errors.length) return { error: r.errors[0]! };
    try { store.saveList(name, r.items, v); } catch { return { error: STORAGE_FULL }; }
    changed();
    return { error: null };
  };
  const health = () => store.loadList('health', validateHealth);
  const labs = () => store.loadList('labs', validateLabs);
  return {
    addHealth: (e: Omit<HealthEntry, 'id'>): Result => { const h = health(); return write('health', [...h, { ...e, id: makeId('h', now(), e.title, h) }], validateHealth); },
    closeHealth: (id: string, end: string): Result => write('health', health().map((e) => (e.id === id ? { ...e, status: 'closed' as const, end } : e)), validateHealth),
    removeHealth: (id: string): Result => write('health', health().filter((e) => e.id !== id), validateHealth),
    addLab: (l: Omit<LabResult, 'id'>): Result => { const x = labs(); return write('labs', [...x, { ...l, id: makeId('l', now(), l.test, x) }], validateLabs); },
    removeLab: (id: string): Result => write('labs', labs().filter((l) => l.id !== id), validateLabs),
    saveContext: (c: HealthContext): Result => write('context', [c], validateContext),
  };
}
