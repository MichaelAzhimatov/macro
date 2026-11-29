// 0.5 sync-client — test support: workout entries, sets and the single fields of a day (notes, sleep, body, session), and what each leaves in the oracle
import { emptyDay, type Day, type Exercise } from '../../0.1-data-model';
import type { Device } from './net';
import { DATES, load, type Op, type OpCtx } from './ops';
import { WIPED } from './oracle';

const num = (text: string | null | undefined) => { const m = /(\d+(?:\.\d+)?)$/.exec(text ?? ''); return m ? Number(m[1]) : null; };
export const liveSets = (dev: Device) => dev.store.loadDays().flatMap((d) => d.training.flatMap((e) => e.sets.map((s) => ({ date: d.date, e, s }))));
/** What the phone saw before it edited a single field: the value it shows, or a cleared field if it holds that field's tombstone. */
const seen = (dev: Device, table: 'weighins' | 'sleep' | 'sessions' | 'notes' | 'body', date: string, id: string, shown: number | null) =>
  (dev.store.getRow(table, date, id)?.deleted ? WIPED : shown);
export const replaceEntry = (day: Day, e: Exercise): Day => ({ ...day, training: day.training.map((x) => (x.id === e.id ? e : x)) });

export function liftOps({ rand, o, nextId }: OpCtx): Record<string, Op> {
  const value = () => o.fresh(() => 1 + rand.int(9000));
  const entryAt = (dev: Device) => { const all = dev.store.loadDays().flatMap((d) => d.training.map((e) => ({ date: d.date, e }))); return rand.pick(all); };
  /** The ids of the sets of an entry as the store gave them, after a save that added id-less sets. */
  const setIds = (dev: Device, date: string, entry: string) => load(dev, date).training.find((x) => x.id === entry)?.sets.map((s) => s[2]!) ?? [];
  return {
    liftLog: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date), id = `e${nextId()}`, loads = [value(), value()];
      dev.store.saveDay({ ...day, training: [...day.training, { id, rev: 0, at: '18:00', exercise: 'Squat', sets: loads.map((l) => [l, 5] as [number, number]) }] });
      o.entries.set(id, date); o.mealDate.set(id, date);
      setIds(dev, date, id).forEach((sid, i) => { o.sets.set(sid, id); o.mealDate.set(sid, date); o.write(`set:${sid}`, undefined, loads[i]!); });
    },
    setAdd: (dev) => {
      const hit = entryAt(dev); if (!hit) return;
      const before = new Set(hit.e.sets.map((s) => s[2])), load1 = value();
      dev.store.saveDay(replaceEntry(load(dev, hit.date), { ...hit.e, sets: [...hit.e.sets, [load1, 5]] }));
      for (const sid of setIds(dev, hit.date, hit.e.id!)) if (!before.has(sid)) { o.sets.set(sid, hit.e.id!); o.mealDate.set(sid, hit.date); o.write(`set:${sid}`, undefined, load1); }
    },
    setEdit: (dev) => {
      const hit = rand.pick(liveSets(dev)); if (!hit) return;
      const next = value();
      dev.store.saveDay(replaceEntry(load(dev, hit.date), { ...hit.e, sets: hit.e.sets.map((s) => (s[2] === hit.s[2] ? [next, s[1], s[2]] : s)) }));
      o.write(`set:${hit.s[2]}`, hit.s[0], next);
    },
    setDelete: (dev) => {
      const hit = rand.pick(liveSets(dev)); if (!hit) return;
      const day = load(dev, hit.date);
      dev.store.saveDay({ ...replaceEntry(day, { ...hit.e, sets: hit.e.sets.filter((s) => s[2] !== hit.s[2]) }), deleted: [...day.deleted, hit.s[2]!] });
      o.deleted.add(hit.s[2]!);
    },
    entryDelete: (dev) => {
      const hit = entryAt(dev); if (!hit) return;
      const day = load(dev, hit.date);
      dev.store.saveDay({ ...day, training: day.training.filter((x) => x.id !== hit.e.id), deleted: [...day.deleted, hit.e.id!] });
      o.deleted.add(hit.e.id!);
    },
    notesEdit: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date), v = value();
      dev.store.saveDay({ ...day, notes: `note ${v}` });
      o.write(`notes:${date}`, seen(dev, 'notes', date, `notes-${date}`, num(day.notes)), v);
    },
    sleepEdit: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date), hours = value() / 400;   // a night is at most 24 hours: the server's validator refuses more
      dev.store.saveDay({ ...day, sleep: { bed: '23:00', wake: '07:00', hours } });
      o.write(`sleep:${date}`, seen(dev, 'sleep', date, `sleep-${date}`, day.sleep.hours), hours);
    },
    bodyEdit: (dev) => {
      const date = rand.pick(DATES)!, site = rand.pick(['waist', 'hips'])!, day = load(dev, date), v = value() / 10;
      dev.store.saveDay({ ...day, body: { ...day.body, [site]: v }, bodyAt: '08:00' });
      o.write(`body:${date}:${site}`, seen(dev, 'body', date, `body-${date}-${site}`, day.body[site] ?? null), v);
    },
    sessionEdit: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date), minutes = value() / 7;   // a session is at most a day: 1440 minutes
      dev.store.saveDay({ ...day, session: { name: 'Training', start: null, end: null, minutes } });
      o.write(`session:${date}`, seen(dev, 'sessions', date, `session-${date}`, day.session?.minutes ?? null), minutes);
    },
    /** The owner clears a field on purpose (the only way a field is cleared). */
    clearField: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date);
      const options = [day.notes && 'notes', day.sleep.hours !== null && 'sleep', day.session && 'session', day.weight.lb !== null && 'weight'].filter(Boolean) as string[];
      const field = rand.pick(options); if (!field) return;
      const rec = field === 'notes' ? num(day.notes) : field === 'sleep' ? day.sleep.hours : field === 'session' ? day.session!.minutes : day.weight.lb;
      dev.store.clearFields(date, [field]);
      o.write(`${field === 'weight' ? 'weight' : field}:${date}`, rec, WIPED);
    },
  };
}
export { emptyDay };
