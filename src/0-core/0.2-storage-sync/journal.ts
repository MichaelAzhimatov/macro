// 0.2 storage-sync — the dirty journal: what changed on this device since it was last synced, and when
import type { Backend } from './store';

const KEY = 'macro.v1.dirty';
export type Dirty = Record<string, string>;   // "day:2030-01-02" | "foods" | "targets" | "list:<name>" -> ISO time of change

export function journal(backend: Backend, now: () => string, problems: Map<string, string[]>) {
  let quiet = false;
  const read = (): Dirty => {
    const raw = backend.getItem(KEY);
    if (raw === null) return {};
    try { return JSON.parse(raw) as Dirty; } catch { problems.set(KEY, [`${KEY}: unreadable, treated as empty`]); return {}; }
  };
  return {
    mark(key: string) { if (!quiet) backend.setItem(KEY, JSON.stringify({ ...read(), [key]: now() })); },
    dirty: read,
    clean(key: string, stamp: string) {
      const d = read();
      if (d[key] === stamp) { delete d[key]; backend.setItem(KEY, JSON.stringify(d)); }
    },
    quietly<T>(fn: () => T): T {
      quiet = true;
      try { return fn(); } finally { quiet = false; }
    },
  };
}
