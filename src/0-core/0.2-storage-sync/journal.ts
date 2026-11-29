// 0.2 storage-sync — the sync journal: what changed on this device, in order, and the server tag last seen for each record
import type { Backend } from './store';

const KEY = 'macro.v1.dirty';
export interface JournalState { n: number; init: boolean; dirty: Record<string, number>; seen: Record<string, string>; cursors: Record<string, number>; rejected: Record<string, string> }

/** A counter orders changes (no clocks). Keys: "<table>:<id>@<date>" for a row, "foods", "targets". `cursors` is how far each row table has been pulled. */
export function journal(backend: Backend, problems: Map<string, string[]>) {
  const read = (): JournalState => {
    const raw = backend.getItem(KEY);
    const empty = { n: 0, init: false, dirty: {}, seen: {}, cursors: {}, rejected: {} };
    if (raw === null) return empty;
    try { return { ...empty, ...(JSON.parse(raw) as Partial<JournalState>) }; } catch {
      problems.set(KEY, [`${KEY}: unreadable, treated as empty`]);
      return empty;
    }
  };
  const edit = (f: (s: JournalState) => void) => { const s = read(); f(s); backend.setItem(KEY, JSON.stringify(s)); };
  return {
    read,
    mark: (key: string) => edit((s) => { s.dirty[key] = ++s.n; delete s.rejected[key]; }),
    /** The server refused this row: stop retrying it (unless it changes again) and keep the reason where the owner can see it. */
    reject: (key: string, stamp: number, reason: string) => edit((s) => { if (s.dirty[key] === stamp) delete s.dirty[key]; s.rejected[key] = reason; }),
    clearRejected: () => { if (Object.keys(read().rejected).length) edit((s) => { s.rejected = {}; }); },
    /** Many marks, one write (a save can touch several rows). */
    markMany: (keys: string[]) => { if (keys.length) edit((s) => { for (const k of keys) s.dirty[k] = ++s.n; }); },
    setCursor: (table: string, seq: number) => edit((s) => { s.cursors[table] = seq; }),
    /** After damage: read every row table from the start again, so what was lost locally comes back from the server. */
    resetCursors: () => edit((s) => { s.cursors = {}; }),
    /** Whole-day keys ("day:<date>") from the older layout become row marks, in ONE write: all or nothing. */
    convertDayKeys: (marksFor: (dates: string[]) => string[]) => {
      const dates = Object.keys(read().dirty).filter((k) => k.startsWith('day:')).map((k) => k.slice(4));
      if (!dates.length) return;
      const marks = marksFor(dates);
      edit((s) => { for (const d of dates) delete s.dirty[`day:${d}`]; for (const k of marks) s.dirty[k] = ++s.n; });
    },
    clean: (key: string, stamp: number) => edit((s) => { if (s.dirty[key] === stamp) delete s.dirty[key]; }),
    setSeen: (key: string, tag: string) => edit((s) => { s.seen[key] = tag; }),
    /** First use only: everything already stored counts as unsynced. */
    init: (keys: () => string[]) => edit((s) => { if (!s.init) { for (const k of keys()) s.dirty[k] = ++s.n; s.init = true; } }),
  };
}
