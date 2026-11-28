// 0.5 sync-client — test support: things that go wrong on a phone: storage cleared, a blob damaged, the owner confirming damage
import type { Device } from './net';
import { DATES, type Op, type OpCtx } from './ops';
import { OLD_DATE } from './ops';

/** `reinstall` rebuilds a device on empty storage (the simulation owns the network). */
export function chaosOps({ rand }: OpCtx, reinstall: (dev: Device) => void, busy: (dev: Device) => boolean): Record<string, Op> {
  return {
    /** Storage cleared or the app reinstalled. Only when everything on the phone has reached the server: otherwise data would truly be lost. */
    clearStorage: (dev) => {
      if (busy(dev) || Object.keys(dev.store.dirty()).length || dev.backend.keys!().some((k) => k.includes('.corrupt.'))) return;
      reinstall(dev);
      dev.staleFoods = null;
    },
    /** One stored blob torn in half. Only data the server already holds (not waiting to be pushed). */
    corrupt: (dev) => {
      const dirty = dev.store.dirty();
      const keys = dev.backend.keys!().filter((k) => /^macro\.v1\.(day\.\d{4}-\d{2}-\d{2}|foods|targets)$/.test(k) && !k.endsWith(OLD_DATE));
      const safe = keys.filter((k) => !dirty[k.replace('macro.v1.day.', 'day:').replace(/^macro\.v1\./, '')] && (k.includes('day.') ? DATES.includes(k.slice(-10)) : true));
      const key = rand.pick(safe); if (!key) return;
      dev.backend.setItem(key, (dev.backend.getItem(key) ?? '').slice(0, 15));
      dev.staleFoods = null;   // the app reloads from storage after damage; nothing held in memory survives it
    },
    /** The owner has looked at the damage and confirms. */
    acknowledge: (dev) => dev.store.acknowledgeProblems(),
  };
}
