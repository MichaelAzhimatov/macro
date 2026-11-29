// 0.5 sync-client — test support: things that go wrong on a phone: storage cleared, a blob damaged, the owner confirming damage
import { ZERO } from '../../0.1-data-model';
import { memoryBackend, type Backend } from '../../0.2-storage-sync';
import type { Device } from './net';
import { DATES, type Op, type OpCtx } from './ops';

const readable = (t: string) => { try { JSON.parse(t); return true; } catch { return false; } };

/** `reinstall` rebuilds a device on empty storage (the simulation owns the network). */
export function chaosOps({ rand, o, nextId }: OpCtx, reinstall: (dev: Device, backend?: Backend) => void, busy: (dev: Device) => boolean): Record<string, Op> {
  return {
    /** Storage cleared or the app reinstalled. Only when everything on the phone has reached the server: otherwise data would truly be lost. */
    clearStorage: (dev) => {
      if (busy(dev) || Object.keys(dev.store.dirty()).length || dev.backend.keys!().some((k) => k.includes('.corrupt.'))) return;
      reinstall(dev);
      dev.staleFoods = null;
    },
    /** A phone still on the older layout (one key per day) holding a day that never synced: the app starts, moves it to rows, and it must reach the server. */
    legacyPhone: (dev) => {
      if (busy(dev) || Object.keys(dev.store.dirty()).length || dev.backend.keys!().some((k) => k.includes('.corrupt.'))) return;
      const date = rand.pick(DATES)!, id = `m${nextId()}`, cal = o.fresh(() => 1 + rand.int(9000)), b = memoryBackend();
      const meal = { id, rev: 0, at: '09:00', name: `meal ${id}`, ...ZERO, cal, q: 100 };
      b.setItem(`macro.v1.day.${date}`, JSON.stringify({ date, meals: [meal] }));
      b.setItem('macro.v1.dirty', JSON.stringify({ n: 1, init: true, dirty: { [`day:${date}`]: 1 }, seen: {} }));
      reinstall(dev, b);
      dev.staleFoods = null;
      o.created.add(id); o.mealDate.set(id, date); o.write(`meal:${id}`, undefined, cal);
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
