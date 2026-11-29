// 0.5 sync-client — test support: things that go wrong on a phone: storage cleared, a blob damaged, the owner confirming damage
import type { Device } from './net';
import { DATES, type Op, type OpCtx } from './ops';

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
    /** One stored blob torn in half. Only data the server already holds (no row of that table-day waits to be pushed). */
    corrupt: (dev) => {
      const dirty = Object.keys(dev.store.dirty());
      const waiting = (blob: string) => { const m = /^macro\.v2\.([a-z_]+)\.(\d{4}-\d{2}-\d{2})$/.exec(blob); return m ? dirty.some((k) => k.startsWith(`${m[1]}:`) && k.endsWith(`@${m[2]}`)) : dirty.includes(blob.slice('macro.v1.'.length)); };
      const keys = dev.backend.keys!().filter((k) => /^macro\.v2\.[a-z_]+\.\d{4}-\d{2}-\d{2}$/.test(k) || /^macro\.v1\.(foods|targets)$/.test(k));
      const key = rand.pick(keys.filter((k) => !waiting(k) && (!/\d$/.test(k) || DATES.includes(k.slice(-10)))));
      if (!key) return;
      dev.backend.setItem(key, (dev.backend.getItem(key) ?? '').slice(0, 15));
      dev.staleFoods = null;   // the app reloads from storage after damage; nothing held in memory survives it
    },
    /** The owner has looked at the damage and confirms. */
    acknowledge: (dev) => { dev.acks++; dev.store.acknowledgeProblems(); },
    /** A blob torn while it holds edits that never reached the server. Those edits are lost, which is allowed only if the phone says so. */
    damageUnsynced: (dev) => {
      type Hit = { scope: string; kind: 'days' | 'foods' | 'targets'; blob: string };
      const waiting = Object.keys(dev.store.dirty()).flatMap((k): Hit[] => {
        const m = /^([a-z_]+):.+@(\d{4}-\d{2}-\d{2})$/.exec(k);
        if (m && DATES.includes(m[2]!)) return [{ scope: `day:${m[2]}`, kind: 'days' as const, blob: `macro.v2.${m[1]}.${m[2]}` }];
        return k === 'foods' || k === 'targets' ? [{ scope: k, kind: k as 'foods' | 'targets', blob: `macro.v1.${k}` }] : [];
      });
      const pick = rand.pick(waiting);
      const raw = pick ? dev.backend.getItem(pick.blob) : null;
      if (!pick || raw === null || !readable(raw)) return;   // a blob that is already damaged holds no unsynced edits to lose
      dev.backend.setItem(pick.blob, raw.slice(0, 15));
      dev.staleFoods = null;
      o.lossy.add(pick.scope);
      dev.store.loadDays(); dev.store.loadFoods(); dev.store.loadTargets();   // the app reads its data again and must notice
      if (!dev.store.damaged().includes(pick.kind)) o.violations.push(`${dev.name}: damage to ${pick.scope}, which had unsynced edits, was not reported`);
    },
  };
}
