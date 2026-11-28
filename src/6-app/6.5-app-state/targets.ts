// 6.5 app-state — targets and the intake profile they came from
import type { Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { startingTargets, validateIntake, type Intake } from '../../5-coach/5.2-intake/index';
import { DEFAULT_TARGETS } from './state';

const KEYS: (keyof Targets)[] = ['cal', 'protein', 'carb', 'fat', 'sugarMax', 'fiberMin'];

/** The stored profile list: each entry must pass 5.2's intake checks. */
export const validateProfile = (raw: unknown) => {
  const checked = (Array.isArray(raw) ? raw : []).map((r) => validateIntake(r));
  return { items: checked.flatMap((c) => (c.intake ? [c.intake] : [])), errors: checked.flatMap((c) => c.errors) };
};

export function startTargets(store: Store) {
  const saved = store.loadTargets();
  return { targets: saved ?? DEFAULT_TARGETS, targetsSaved: saved !== null, profile: store.loadList('profile', validateProfile)[0] ?? null };
}

const problem = (t: unknown, intake?: Intake): string | null => {
  const o = (t ?? {}) as Record<string, unknown>;
  if (!KEYS.every((k) => typeof o[k] === 'number' && Number.isFinite(o[k]) && (o[k] as number) >= 0)) {
    return 'targets must be six numbers, none negative';
  }
  if (!intake) return null;
  const v = validateIntake(intake);
  if (!v.intake) return v.errors.join('; ');
  return startingTargets(v.intake).errors.join('; ') || null;   // 5.2 refuses unsafe profiles
};

/** Validate, then save. Anything wrong returns the message and writes nothing. */
export function saveTargets(store: Store, t: Targets, intake?: Intake): { error: string | null; profile?: Intake } {
  const error = problem(t, intake);
  if (error) return { error };
  if (intake) store.saveList('profile', [intake], validateProfile);
  store.saveTargets(t);
  return { error: null, ...(intake ? { profile: intake } : {}) };
}
