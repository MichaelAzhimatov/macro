// 0.5 sync-client — test support: a stale copy of a day saved late, and two phones acting on sibling sets of one exercise without syncing
import type { Day } from '../../0.1-data-model';
import type { Device } from './net';
import { load, type Op, type OpCtx } from './ops';
import { replaceEntry } from './lift-ops';

export function duelOps({ rand, o, devices }: OpCtx): Record<string, Op> {
  const value = () => o.fresh(() => 1 + rand.int(9000));
  const held = new Map<string, Day>();   // per phone: the copy of a day it kept on screen
  const ids = (dev: Device, date: string, entry: string) => load(dev, date).training.find((x) => x.id === entry)?.sets.map((s) => s[2]!) ?? [];
  const delSet = (d: Device, date: string, entry: string, sid: string) => {
    const day = load(d, date), e = day.training.find((x) => x.id === entry); if (!e) return;
    d.store.saveDay({ ...replaceEntry(day, { ...e, sets: e.sets.filter((s) => s[2] !== sid) }), deleted: [...day.deleted, sid] });
    o.deleted.add(sid);
  };
  const editSet = (d: Device, date: string, entry: string, sid: string) => {
    const day = load(d, date), e = day.training.find((x) => x.id === entry), s = e?.sets.find((x) => x[2] === sid); if (!e || !s) return;
    const next = value();
    d.store.saveDay(replaceEntry(day, { ...e, sets: e.sets.map((x) => (x[2] === sid ? [next, x[1], sid] : x)) }));
    o.write(`set:${sid}`, s[0], next);
  };
  const addSet = (d: Device, date: string, entry: string) => {
    const day = load(d, date), e = day.training.find((x) => x.id === entry); if (!e) return;
    const before = new Set(e.sets.map((s) => s[2])), next = value();
    d.store.saveDay(replaceEntry(day, { ...e, sets: [...e.sets, [next, 5]] }));
    for (const sid of ids(d, date, entry)) if (!before.has(sid)) { o.sets.set(sid, entry); o.mealDate.set(sid, date); o.write(`set:${sid}`, undefined, next); }
  };
  return {
    /** A phone keeps a day on screen; others add, delete and sync meanwhile; then it saves that old copy with one change. What was deleted in
     *  between must stay deleted, what was added must stay. (Single fields are taken as they are now: re-saving those is a real edit.) */
    staleSave: (dev) => {
      const copy = held.get(dev.name);
      if (!copy) { const day = rand.pick(dev.store.loadDays()); if (day) held.set(dev.name, structuredClone(day)); return; }
      held.delete(dev.name);
      const now = load(dev, copy.date);
      const gone = (id: string) => !now.meals.some((m) => m.id === id) && !now.training.some((e) => e.id === id);
      const training = now.training.map((e) => {   // an entry held in both: its sets now, plus any set of the old copy that was deleted since
        const old = copy.training.find((x) => x.id === e.id);
        return old ? { ...e, sets: [...e.sets, ...old.sets.filter((s) => !e.sets.some((t) => t[2] === s[2]))] } : e;
      });
      const day: Day = { ...now, meals: [...now.meals, ...copy.meals.filter((m) => gone(m.id!))], training: [...training, ...copy.training.filter((e) => gone(e.id!))] };
      const live = now.training.flatMap((e) => e.sets.map((s) => ({ e, s })));
      const hit = rand.pick(live);
      if (hit) {   // the one change: a set that is still there
        const next = value();
        day.training = day.training.map((e) => (e.id === hit.e.id ? { ...e, sets: e.sets.map((s) => (s[2] === hit.s[2] ? [next, s[1], s[2]] as typeof s : s)) } : e));
        o.write(`set:${hit.s[2]}`, hit.s[0], next);
      }
      dev.store.saveDay(day);
    },
    /** Two phones act on sibling sets of one exercise, neither syncing in between: delete+delete, delete+edit (of the same set), add+delete. */
    setDuel: (dev) => {
      const q = rand.pick(devices.filter((d) => d !== dev)); if (!q) return;
      const shared = dev.store.loadDays().flatMap((d) => d.training.map((e) => ({ date: d.date, e }))).map((x) => {
        const theirs = new Set(ids(q, x.date, x.e.id!));
        return { ...x, both: x.e.sets.map((s) => s[2]!).filter((sid) => theirs.has(sid)) };
      }).filter((x) => x.both.length >= 2);
      const hit = rand.pick(shared); if (!hit) return;
      const [s1, s2] = hit.both as [string, string], mode = rand.pick(['delDel', 'delEdit', 'addDel'])!;
      if (mode === 'delDel') { delSet(dev, hit.date, hit.e.id!, s1); delSet(q, hit.date, hit.e.id!, s2); }
      else if (mode === 'delEdit') { delSet(dev, hit.date, hit.e.id!, s1); editSet(q, hit.date, hit.e.id!, s1); }
      else { addSet(dev, hit.date, hit.e.id!); delSet(q, hit.date, hit.e.id!, s1); }
    },
  };
}
