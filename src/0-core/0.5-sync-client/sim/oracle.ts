// 0.5 sync-client — test support: what happened, kept as a causal history, so the end state can be judged
import type { Day } from '../../0.1-data-model';
/** A day's weight cleared on purpose: shown as no weight, but not the same as never having had one. */
export const WIPED = -1;

/** Values written to one record (a meal's cal, a day's weight, a food, the targets), and which of them were overwritten by someone who had seen them. */
export function oracle() {
  const versions = new Map<string, { seen: Set<number | null>; over: Set<number | null> }>();
  const used = new Set<number>();
  return {
    versions, deleted: new Set<string>(), foodsDeleted: new Set<string>(), lists: new Set<string>(),
    created: new Set<string>(), foodsAdded: new Set<string>(),
    /** Exercise entries and sets made (id -> date, id -> entry); the day a set or entry was made on goes in `mealDate` like a meal's. */
    entries: new Map<string, string>(), sets: new Map<string, string>(),
    /** Records ('day:<date>', 'foods', 'targets') whose unsynced edits were damaged on a phone: that loss is allowed, if it was reported. */
    lossy: new Set<string>(), mealDate: new Map<string, string>(), violations: [] as string[],
    /** A whole day was deleted on purpose: everything it held is gone, every single field is cleared (the value it had is overwritten). */
    wipe(day: Day) {
      const num = (t: string | null | undefined) => { const m = /(\d+(?:\.\d+)?)$/.exec(t ?? ''); return m ? Number(m[1]) : null; };
      for (const m of day.meals) this.deleted.add(m.id!);
      for (const e of day.training) { this.deleted.add(e.id!); for (const s of e.sets) this.deleted.add(s[2]!); }
      const clear = (record: string, has: boolean, base: number | null) => { if (has && versions.has(record)) this.write(record, base, WIPED); };   // only what the phone held is cleared
      clear(`weight:${day.date}`, day.weight.lb !== null, day.weight.lb); clear(`notes:${day.date}`, !!day.notes, num(day.notes)); clear(`sleep:${day.date}`, day.sleep.hours !== null, day.sleep.hours);
      clear(`session:${day.date}`, !!day.session, day.session?.minutes ?? null);
      for (const [site, v] of Object.entries(day.body)) clear(`body:${day.date}:${site}`, true, v);
    },
    /** Forget what was written to damaged records before the finale; those edits are gone for good, the rest is judged strictly again. */
    dropLossy() {
      for (const scope of this.lossy) {
        if (scope.startsWith('day:')) {
          const date = scope.slice(4);
          for (const [id, d] of this.mealDate) if (d === date) { this.created.delete(id); this.deleted.delete(id); this.entries.delete(id); this.sets.delete(id); versions.delete(`meal:${id}`); versions.delete(`set:${id}`); }
          for (const k of [...versions.keys()]) if (k.endsWith(`:${date}`) || k.includes(`:${date}:`)) versions.delete(k);
        } else if (scope === 'foods') {
          this.foodsAdded.clear(); this.foodsDeleted.clear();
          for (const k of [...versions.keys()]) if (k.startsWith('food:')) versions.delete(k);
        } else versions.delete('targets');
      }
      this.lossy.clear();
    },
    /** Record that `value` was written over `base` (what the writer saw; undefined for a first write). */
    write(record: string, base: number | null | undefined, value: number | null) {
      const r = versions.get(record) ?? versions.set(record, { seen: new Set(), over: new Set() }).get(record)!;
      if (base !== undefined) r.over.add(base);
      r.seen.add(value);
    },
    /** A number nobody has written yet, from the run's own random source (so edits can be lower as well as higher). */
    fresh(pick: () => number): number { let v = pick(); while (used.has(v)) v = pick(); used.add(v); return v; },
    /** The values no one overwrote: the latest causal writes, and writes that were truly concurrent. */
    leaves: (record: string) => { const r = versions.get(record); return r ? [...r.seen].filter((v) => !r.over.has(v)) : []; },
  };
}
export type Oracle = ReturnType<typeof oracle>;
