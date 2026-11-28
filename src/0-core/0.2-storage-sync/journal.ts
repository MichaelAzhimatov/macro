// 0.2 storage-sync — the sync journal: what changed on this device, in order, and the server tag last seen for each record
import type { Backend } from './store';

const KEY = 'macro.v1.dirty';
export interface JournalState { n: number; init: boolean; dirty: Record<string, number>; seen: Record<string, string> }

/** A counter orders changes (no clocks). Keys: "day:<date>", "foods", "targets". */
export function journal(backend: Backend, problems: Map<string, string[]>) {
  const read = (): JournalState => {
    const raw = backend.getItem(KEY);
    const empty = { n: 0, init: false, dirty: {}, seen: {} };
    if (raw === null) return empty;
    try { return { ...empty, ...(JSON.parse(raw) as Partial<JournalState>) }; } catch {
      problems.set(KEY, [`${KEY}: unreadable, treated as empty`]);
      return empty;
    }
  };
  const edit = (f: (s: JournalState) => void) => { const s = read(); f(s); backend.setItem(KEY, JSON.stringify(s)); };
  return {
    read,
    mark: (key: string) => edit((s) => { s.dirty[key] = ++s.n; }),
    clean: (key: string, stamp: number) => edit((s) => { if (s.dirty[key] === stamp) delete s.dirty[key]; }),
    setSeen: (key: string, tag: string) => edit((s) => { s.seen[key] = tag; }),
    /** First use only: everything already stored counts as unsynced. */
    init: (keys: () => string[]) => edit((s) => { if (!s.init) { for (const k of keys()) s.dirty[k] = ++s.n; s.init = true; } }),
  };
}
