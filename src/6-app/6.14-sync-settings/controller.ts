// 6.14 sync-settings — runs sync when asked or after changes (debounced), one at a time, and reports where it stands
import type { Store } from '../../0-core/0.2-storage-sync';
import type { SyncResult } from '../../0-core/0.5-sync-client';
import type { SyncConfig } from './config';
import { debounced, pillText, statusText, type StatusInput, type Timers } from './status';

export interface SyncDeps {
  app: { syncNow: <R>(run: () => Promise<R>) => Promise<R> };   // 6.5: one sync at a time, then re-reads what it merged in
  store: Pick<Store, 'damaged' | 'acknowledgeProblems'>;
  load: () => SyncConfig | null;
  make: (cfg: SyncConfig) => { sync: () => Promise<SyncResult> };
  now?: () => Date; ms?: number; timers?: Timers;
}

export type SyncController = ReturnType<typeof createSyncController>;

export function createSyncController(d: SyncDeps) {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((f) => f());
  let last: SyncResult | null = null, at: Date | null = null, busy = false, again = false, problem: string | null = null;
  const input = (): StatusInput => ({ configured: d.load() !== null, busy, damaged: d.store.damaged(), last, at, problem });

  const syncNow = async (): Promise<SyncResult | null> => {
    const cfg = d.load();
    if (!cfg) return null;
    busy = true; tell();
    try {
      last = await d.app.syncNow(() => d.make(cfg).sync());
    } catch {
      last = { status: 'error', message: '', pushed: 0, pulled: 0 };
    }
    at = (d.now ?? (() => new Date()))(); busy = false; tell();
    if (again) { again = false; void trigger(); }   // something changed while it ran
    return last;
  };
  const trigger = async () => { if (busy) again = true; else await syncNow(); };
  const wait = debounced(() => void trigger(), d.ms ?? 3000, d.timers);

  return {
    syncNow,
    /** Call after any change made by the user, on start, and when the app returns to the front. */
    schedule: () => { if (d.load()) wait.call(); },
    acknowledge: async () => {
      try { d.store.acknowledgeProblems(); problem = null; } catch { problem = "Couldn't save your confirmation. Try again."; tell(); return; }   // e.g. the phone is full
      tell(); await syncNow();
    },
    status: () => statusText(input()),
    pill: () => pillText(input()),
    state: () => input(),
    subscribe: (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); },
  };
}
