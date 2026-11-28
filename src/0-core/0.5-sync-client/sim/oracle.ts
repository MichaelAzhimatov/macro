// 0.5 sync-client — test support: what happened, kept as a causal history, so the end state can be judged
/** A day's weight cleared on purpose: shown as no weight, but not the same as never having had one. */
export const WIPED = -1;

/** Values written to one record (a meal's cal, a day's weight, a food, the targets), and which of them were overwritten by someone who had seen them. */
export function oracle() {
  const versions = new Map<string, { seen: Set<number | null>; over: Set<number | null> }>();
  const used = new Set<number>();
  return {
    versions, deleted: new Set<string>(), foodsDeleted: new Set<string>(), lists: new Set<string>(),
    created: new Set<string>(), foodsAdded: new Set<string>(),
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
