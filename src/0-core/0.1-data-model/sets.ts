// 0.1 data model — set helpers: which sets count as working sets
import type { SetEntry, SetExtra } from './types';

export const SET_TYPES: readonly NonNullable<SetExtra['t']>[] = ['w', 'd', 'f'];   // warm-up, drop, to failure; absent means a working set
/** RPE is 5 to 10 in steps of 0.5. */
export const validRpe = (v: unknown): v is number => typeof v === 'number' && v >= 5 && v <= 10 && Number.isInteger(v * 2);

export const isWarmup = (s: SetEntry): boolean => s[3]?.t === 'w';

/** The sets that count toward volume, records, hints and charts: warm-ups never do. Drop and failure sets are real work and stay. */
export const workingSets = (sets: SetEntry[]): SetEntry[] => sets.filter((s) => !isWarmup(s));

/** A set tuple; the id and the 4th item only when there is something to carry. */
export const makeSet = (weight: number, reps: number, id?: string, extra?: SetExtra): SetEntry => (extra && (extra.t || extra.rpe !== undefined) ? [weight, reps, id, extra] : id !== undefined ? [weight, reps, id] : [weight, reps]);
