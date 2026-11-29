// 0.5 sync-client — test support: the finale for workouts: after everything converged, one phone deletes a set and a whole exercise, another
// phone that still holds the copy from before saves it with one change; neither the set nor the exercise may come back anywhere
import type { Day } from '../../0.1-data-model';
import type { Device } from './net';
import type { Oracle } from './oracle';
import { load } from './ops';

const DATE = '2030-03-04';   // a date of its own, so nothing else touches it
export interface SetFinale { e1: string; e2: string; s1: string; s2: string }

/** Stage 1: phone A logs two exercises, the first with two sets. */
export function finaleSetsWrite(o: Oracle, devices: Device[], nextId: () => number): SetFinale | null {
  const a = devices[0]; if (!a) return null;
  const e1 = `fe${nextId()}`, e2 = `fe${nextId()}`, day = load(a, DATE);
  a.store.saveDay({ ...day, training: [...day.training, { id: e1, rev: 0, at: '18:00', exercise: 'Squat', sets: [[9001, 5], [9002, 5]] }, { id: e2, rev: 0, at: '18:30', exercise: 'Bench Press', sets: [[9003, 5]] }] });
  const after = load(a, DATE);
  const sets = (e: string) => after.training.find((x) => x.id === e)?.sets.map((s) => s[2]!) ?? [];
  const [s1, s2] = sets(e1) as [string, string];
  for (const [e, list] of [[e1, sets(e1)], [e2, sets(e2)]] as const) {
    o.entries.set(e, DATE); o.mealDate.set(e, DATE);
    list.forEach((sid, i) => { o.sets.set(sid, e); o.mealDate.set(sid, DATE); o.write(`set:${sid}`, undefined, [9001, 9002, 9003][e === e1 ? i : 2]!); });
  }
  return { e1, e2, s1, s2 };
}

/** Stage 2: phone A deletes the first set of the first exercise and the whole second exercise, then adds a set to the first exercise. With set ids
 *  by position the remaining set would take the deleted one's id and the new set the remaining one's. */
export function finaleSetsDelete(o: Oracle, devices: Device[], f: SetFinale) {
  const a = devices[0]!, day = load(a, DATE), e = day.training.find((x) => x.id === f.e1)!;
  a.store.saveDay({ ...day, training: day.training.filter((x) => x.id !== f.e2).map((x) => (x.id === f.e1 ? { ...e, sets: e.sets.filter((s) => s[2] !== f.s1) } : x)), deleted: [...day.deleted, f.s1, f.e2] });
  o.deleted.add(f.s1); o.deleted.add(f.e2);
  const now = load(a, DATE), e1 = now.training.find((x) => x.id === f.e1)!, before = new Set(e1.sets.map((s) => s[2]));
  a.store.saveDay({ ...now, training: now.training.map((x) => (x.id === f.e1 ? { ...e1, sets: [...e1.sets, [9004, 5]] } : x)) });
  for (const s of load(a, DATE).training.find((x) => x.id === f.e1)!.sets) if (!before.has(s[2])) { o.sets.set(s[2]!, f.e1); o.mealDate.set(s[2]!, DATE); o.write(`set:${s[2]}`, undefined, 9004); }
}

/** Stage 3: phone B saves the copy it held before the deletes, with one change: it edits the set that was deleted meanwhile (a delete outranks that). */
export function finaleSetsStale(o: Oracle, devices: Device[], f: SetFinale, copy: Day | undefined) {
  const b = devices[1]; if (!b || !copy) return;
  b.store.saveDay({ ...copy, training: copy.training.map((e) => (e.id === f.e1 ? { ...e, sets: e.sets.map((s) => (s[2] === f.s1 ? [9997, s[1], s[2]] as typeof s : s)) } : e)) });
  o.write(`set:${f.s1}`, 9001, 9997);   // judged only if the set were alive: it is deleted, so it must simply stay away
}

export { DATE as SET_FINALE_DATE };
