// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Composite, Day, Food, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import type { FoodTable } from '../../1-nutrition/1.2-food-table/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { validateReviewItems, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { validateContext, validateHealth, validateLabs, type HealthContext, type HealthEntry, type LabResult } from '../../3-progress/3.5-health/index';
import { healthActions } from './health-actions';
import { validateActions, type ActionItem } from '../../3-progress/3.6-action-items/index';
import { deleteFood as dropFood, importFoods as putFoods, saveFood as putFood, startFoods } from './foods';
import { mergeDays } from './merge-days';
import { saveTargets as putTargets, startTargets, validateProfile } from './targets';
import { dayActions } from './days';
import { validateRoutines } from '../../2-training/2.2-routines/index';
import { validateSession } from './session-store';
import { workoutActions } from './workout';
import { startExercises, validateAliases, validateCustom, validateFavourites, type AliasRow } from './exercise-store';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import type { Session } from '../../2-training/2.3-live-session/index';
import { cleanWeights, localDate } from './state';

import { asStored, restoreRows, type RestoreInput } from './restore';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; labs: LabResult[]; context: HealthContext; problems: string[];
  targetsSaved: boolean; profile: Intake | null; storageError: string | null;   // no saved targets = first run: show onboarding
  lib: Library; aliases: AliasRow[]; favourites: string[]; routines: Routine[]; session: Session | null;   // the workout side
}

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  let storageError: string | null = null;   // set when a save failed because the phone is full
  const { logMeal, deleteMeal, logWeight } = dayActions(store, now, (d) => { days = d; }, (p) => { storageError = p; });
  const names = startExercises(store);
  const w = workoutActions(store, now, (d) => { days = d; }, names.lib);
  const foods = startFoods(store);
  const lists = () => ({ review: store.loadList('review', validateReviewItems), health: store.loadList('health', validateHealth), actions: store.loadList('actions', validateActions), labs: store.loadList('labs', validateLabs), context: store.loadList('context', validateContext)[0] ?? {} });
  const live = { table: foods.table, ...startTargets(store), ...lists() };   // the parts the app can change

  const hl = healthActions(store, now, () => Object.assign(live, lists()));
  const snapshot = (): Snapshot => ({
    days, ...live, storageError, lib: names.lib(), aliases: names.aliases(), favourites: names.favourites(), routines: w.routines(), session: w.session(), today: localDate(now()), problems: [...foods.problems, ...store.problems(), ...names.problems()],
  });
  const saveFood = (food: Food, oldKey?: string) => {
    const r = putFood(store, food, oldKey);
    if (r.table) live.table = r.table;
    return { error: r.error, dropped: r.dropped };
  };
  const deleteFood = (key: string) => {
    const r = dropFood(store, key);
    live.table = r.table ?? live.table;
    return { error: r.error, dropped: r.dropped };
  };
  /** Save targets (and the intake they came from); a bad value or a profile 5.2 refuses saves nothing. */
  const saveTargets = (t: Targets, intake?: Intake) => {
    const r = putTargets(store, t, intake);
    if (!r.error) Object.assign(live, { targets: t, targetsSaved: true, ...(r.profile ? { profile: r.profile } : {}) });
    return { error: r.error };
  };
  /** Re-read everything from the store: on focus / visibilitychange, and after a sync changed what is stored. */
  const reload = () => { days = store.loadDays(); Object.assign(live, { table: startFoods(store).table, ...startTargets(store), ...lists() }); };
  /** Run a sync (0.5's `client.sync()`), then show what it merged in. Returns the sync's own result, e.g. for "Not synced — offline". */
  let running: Promise<unknown> | null = null;   // a second tap while a sync runs gets the same sync, not another
  const syncNow = <R>(run: () => Promise<R>): Promise<R> => {
    running ??= (async () => { try { return await run(); } finally { reload(); running = null; } })();
    return running as Promise<R>;
  };
  /** Merge a file's days into the stored ones by date; only changed days are saved.
   *  A big import is slow while each saveDay rewrites all days; lane C's per-day keys remove that. */
  const importDays = (file: Day[]) => {
    const r = mergeDays(store.loadDays(), cleanWeights(file).days);
    for (const d of r.changed) store.saveDay(d);
    days = r.days;
    return r;
  };
  const importFoods = (f: Food[], c: Composite[]) => {
    const r = putFoods(store, f, c);
    live.table = r.table;
    return r;
  };
  /** Everything that is stored, as one JSON text (the only way data leaves the phone, and only when the user downloads it).
   *  Read fresh from the store; `kept` holds the raw copies set aside when a blob could not be read. */
  const exportAll = () => JSON.stringify({
    version: 1, exportedAt: localDate(now()), days: store.loadDays(), foods: store.loadFoods().foods, composites: store.loadFoods().composites,
    targets: store.loadTargets(), profile: store.loadList('profile', validateProfile)[0] ?? null, routines: store.loadList('routines', validateRoutines),
    review: store.loadList('review', validateReviewItems), health: store.loadList('health', validateHealth), actions: store.loadList('actions', validateActions),
    labs: store.loadList('labs', validateLabs), context: store.loadList('context', validateContext)[0] ?? {},
    aliases: store.loadList('aliases', validateAliases), customExercises: store.loadList('exercises', validateCustom),
    favourites: store.loadList('favourites', validateFavourites).map((f) => f.id),
    session: store.loadList('session', validateSession)[0] ?? null,
    plan: store.loadList('plan', asStored)[0] ?? null,             // 6.16's plan row, as stored; 6.16 checks it when it loads
    foodPrefs: store.loadList('foodPrefs', asStored)[0] ?? null,   // 6.17's food preferences row, as stored; 6.17 checks it when it loads
    kept: store.kept(['days', 'foods', 'targets', 'profile', 'routines', 'session', 'review', 'health', 'actions', 'labs', 'context', 'aliases', 'exercises', 'plan', 'foodPrefs', 'favourites']),
  }, null, 2);
  /** Put rows from a backup file into the stored lists (see restore.ts), then show them. */
  const restoreLists = (input: RestoreInput) => { const r = restoreRows(store, input, saveTargets); reload(); names.reloadFavourites(); return r; };
  return { snapshot, restoreLists, deletedIds: (name: string) => store.deletedIds(name), logMeal, deleteMeal, logWeight, saveFood, deleteFood, saveTargets, reload, syncNow, workout: w, health: hl, importDays, importFoods, exportAll, confirmAlias: names.confirmAlias, removeAlias: names.removeAlias, addCustomExercise: names.addCustomExercise, toggleFavourite: names.toggleFavourite };
}

export type App = ReturnType<typeof createApp>;
