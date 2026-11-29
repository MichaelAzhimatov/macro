// 6.5 app-state — restoring rows from a backup file: each list is checked whole and saved only if clean; the app's own targets check applies
import type { Store } from '../../0-core/0.2-storage-sync/index';
import type { Targets } from '../../0-core/0.1-data-model/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { validateRoutines } from '../../2-training/2.2-routines/index';
import { validateReviewItems } from '../../3-progress/3.4-review-items/index';
import { validateActions } from '../../3-progress/3.6-action-items/index';
import { validateContext, validateHealth, validateLabs } from '../../3-progress/3.5-health/index';
import { validateAliases, validateCustom, validateFavourites } from './exercise-store';
import { validateProfile } from './targets';

type Check = (raw: unknown) => { items: unknown[]; errors: string[] };
/** A backup copies a list as it is stored: any object rows, nothing checked or dropped. The screen that reads them checks them again. */
export const asStored: Check = (raw) => ({ items: (Array.isArray(raw) ? raw : []).filter((r): r is object => typeof r === 'object' && r !== null), errors: [] });

/** Backup list name -> [stored list name, its check]. */
const LISTS: Record<string, [string, Check]> = {
  routines: ['routines', validateRoutines], review: ['review', validateReviewItems], health: ['health', validateHealth], actions: ['actions', validateActions],
  labs: ['labs', validateLabs], aliases: ['aliases', validateAliases], customExercises: ['exercises', validateCustom], favourites: ['favourites', validateFavourites],
};
const SINGLES: Record<string, [string, Check]> = { plan: ['plan', asStored], foodPrefs: ['foodPrefs', asStored], context: ['context', validateContext], profile: ['profile', validateProfile] };

export interface RestoreInput { lists: Record<string, unknown[]>; singles: { targets?: Targets; [k: string]: unknown } }

/** Save the merged lists and the single rows (only those the phone had none of). Returns what was saved and what was refused, with the reason. */
export function restoreRows(store: Store, input: RestoreInput, saveTargets: (t: Targets, intake?: Intake) => { error: string | null }) {
  const saved: string[] = [], errors: string[] = [];
  const put = (label: string, name: string, items: unknown[], check: Check) => {
    const r = check(items);
    if (r.errors.length) { errors.push(`${label}: ${r.errors[0]}`); return; }
    try { store.saveList(name, items, check); saved.push(label); } catch { errors.push(`${label}: storage full — not saved`); }
  };
  for (const [label, items] of Object.entries(input.lists)) if (LISTS[label]) put(label, LISTS[label]![0], items, LISTS[label]![1]);
  const { targets, profile, ...rest } = input.singles;
  for (const [label, row] of Object.entries(rest)) if (SINGLES[label] && row != null) put(label, SINGLES[label]![0], [row], SINGLES[label]![1]);
  if (targets) {
    const r = saveTargets(targets, profile as Intake | undefined);
    if (r.error) errors.push(`targets: ${r.error}`); else saved.push('targets');
  } else if (profile) put('profile', 'profile', [profile], validateProfile);
  return { saved, errors };
}
