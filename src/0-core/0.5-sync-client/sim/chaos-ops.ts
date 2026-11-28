// 0.5 sync-client — test support: things that go wrong on a phone: storage cleared, a blob damaged, the owner confirming damage
import type { Device } from './net';
import { DATES, type Op, type OpCtx } from './ops';
import { OLD_DATE } from './ops';

const readable = (t: string) => { try { JSON.parse(t); return true; } catch { return false; } };

/** `reinstall` rebuilds a device on empty storage (the simulation owns the network). */
export function chaosOps({ rand, o }: OpCtx, reinstall: (dev: Device) => void, busy: (dev: Device) => boolean): Record<string, Op> {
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
    acknowledge: (dev) => { dev.acks++; dev.store.acknowledgeProblems(); },
    /** A blob torn while it holds edits that never reached the server. Those edits are lost, which is allowed only if the phone says so. */
    damageUnsynced: (dev) => {
      const key = rand.pick(Object.keys(dev.store.dirty()).filter((k) => k === 'foods' || k === 'targets' || (k.startsWith('day:') && DATES.includes(k.slice(4)))));
      const blob = key && (key.startsWith('day:') ? `macro.v1.day.${key.slice(4)}` : `macro.v1.${key}`);
      const raw = blob ? dev.backend.getItem(blob) : null;
      if (!key || !blob || raw === null || !readable(raw)) return;   // a blob that is already damaged holds no unsynced edits to lose
      dev.backend.setItem(blob, raw.slice(0, 15));
      dev.staleFoods = null;
      o.lossy.add(key);
      dev.store.loadDays(); dev.store.loadFoods(); dev.store.loadTargets();   // the app reads its data again and must notice
      if (!dev.store.damaged().includes(key.startsWith('day:') ? 'days' : key as 'foods' | 'targets')) o.violations.push(`${dev.name}: damage to ${key}, which had unsynced edits, was not reported`);
    },
  };
}
