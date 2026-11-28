// 0.2 storage-sync — an edit made here: bump the rev of whatever changed against what is stored
import type { Day, Revs } from '../0.1-data-model';
import { GROUPS, DELETE_JUMP, canon, normKey, type FoodsRecord, type Revisioned } from './merge';
import type { Targets } from '../0.1-data-model';

const j = canon;
const withoutRev = (x: object) => { const { rev: _r, ...rest } = x as { rev?: number }; return canon(rest); };

/** `next` is a normalised day; `stored` is what the device holds now (a blank day for a new date). */
export function stampDay(next: Day, stored: Day): Day {
  const same = <T extends { id?: string; rev?: number }>(xs: T[], old: T[]) => xs.map((x) => {
    const was = old.find((o) => o.id === x.id);
    return was ? { ...x, rev: withoutRev(was) === withoutRev(x) ? was.rev ?? 0 : (was.rev ?? 0) + 1 } : x;
  });
  const revs = { ...next.revs };
  for (const g of Object.keys(GROUPS) as (keyof Revs)[]) {
    revs[g] = j(GROUPS[g](next)) === j(GROUPS[g](stored)) ? stored.revs[g] : stored.revs[g] + 1;
  }
  return { ...next, meals: same(next.meals, stored.meals), training: same(next.training, stored.training), revs };
}

export function stampFoods(next: FoodsRecord, stored: FoodsRecord): FoodsRecord {
  const stamp = <T extends { key: string; rev?: number }>(xs: T[], old: T[], tomb: (k: string) => number | undefined) => xs.map((x) => {
    const was = old.find((o) => normKey(o.key) === normKey(x.key)), t = tomb(x.key);
    if (was) return { ...x, rev: withoutRev(was) === withoutRev(x) ? was.rev ?? 0 : (was.rev ?? 0) + 1 };
    // a copy that already has a rev is an old copy being saved again: it stays deleted. A fresh food added again outranks the delete.
    return t === undefined || x.rev !== undefined ? { ...x, rev: x.rev ?? 0 } : { ...x, rev: t + 1 };
  });
  const dead = stored.deleted ?? {};
  return { ...next, foods: stamp(next.foods, stored.foods, (k) => dead[`f:${normKey(k)}`]), composites: stamp(next.composites, stored.composites, () => undefined) };
}

export function stampTargets(next: Targets, stored: Revisioned<Targets> | null): Revisioned<Targets> {
  if (!stored) return { ...next, rev: 0 };
  return { ...next, rev: withoutRev(stored) === withoutRev(next) ? stored.rev ?? 0 : (stored.rev ?? 0) + 1 };
}

/** The tombstone rev for deleting a food: far above any ordinary edit count. */
export const tombRev = (rev: number | undefined) => (rev ?? 0) + DELETE_JUMP;
