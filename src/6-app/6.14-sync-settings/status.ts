// 6.14 sync-settings — what the sync line and the Home pill say, and the debounce behind auto-sync
import type { SyncResult } from '../../0-core/0.5-sync-client';

export interface StatusInput { configured: boolean; busy: boolean; damaged: string[]; last: SyncResult | null; at: Date | null; problem?: string | null }

const pad = (n: number) => String(n).padStart(2, '0');
const WORDS: Record<SyncResult['status'], string> = {
  ok: '', offline: "Offline. It will sync when you're back online.", rejected: "The server didn't accept your key. Check it below.",
  error: 'Server problem. It will try again.', conflict: 'Changed elsewhere. It tried again; sync once more.',
  'too-large': 'Some data is too big to sync. Remove old entries or foods you no longer need.',
  damaged: "Some data on this phone is damaged, so that part isn't syncing. Review it below, then confirm.",
};
const DAMAGED = WORDS.damaged;

/** One plain line for the Settings card. Damaged data comes first: it is why nothing is syncing. */
export function statusText(s: StatusInput): string {
  if (!s.configured) return 'Sync is off. Enter your server URL and key.';
  if (s.damaged.length) return DAMAGED;
  if (s.busy) return 'Syncing…';
  if (s.problem) return s.problem;
  if (!s.last) return 'Not synced yet.';
  return s.last.status === 'ok' ? `Synced at ${pad(s.at?.getHours() ?? 0)}:${pad(s.at?.getMinutes() ?? 0)}` : WORDS[s.last.status];
}

/** The Home pill: only when sync is set up and something needs the owner (damaged data, a rejected key, data too big to sync). */
export function pillText(s: StatusInput): string | null {
  if (!s.configured) return null;
  if (s.damaged.length) return 'Sync: damaged data, open Settings';
  if (s.last?.status === 'rejected') return 'Sync: key rejected';
  if (s.last?.status === 'too-large') return 'Sync: some data too large';
  return null;
}

/** The start of a kept copy on one line, so the owner can recognise it. */
export function keptPreview(raw: string): string {
  const one = raw.replace(/\s+/g, ' ').trim();
  return one.length > 80 ? `${one.slice(0, 80)}…` : one;
}

export interface Timers { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void }
const REAL: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

/** `call()` runs `run` once, `ms` after the last call. */
export function debounced(run: () => void, ms: number, timers: Timers = REAL) {
  let id: unknown;
  const cancel = () => { if (id !== undefined) timers.clear(id); id = undefined; };
  return { call: () => { cancel(); id = timers.set(() => { id = undefined; run(); }, ms); }, cancel };
}
