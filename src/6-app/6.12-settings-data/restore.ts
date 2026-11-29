// 6.12 settings-data — restoring a backup: read and check the file, compare it with this phone's export, and say what would come in. Nothing is ever deleted.
import type { Composite, Day, Food } from '../../0-core/0.1-data-model/index';
import { cleanWeights, DEFAULT_TARGETS, mergeDays } from '../6.5-app-state/index';
import { validatePlan } from '../6.16-plan-screen/index';
import { validateFoodPrefs } from '../6.17-food-coach/index';
import { checkDays } from './restore-days';

type Obj = Record<string, unknown>;
type Item = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const STORED: Record<string, string> = { customExercises: 'exercises' };   // backup list name -> the phone's stored list name, where they differ
const LISTS = ['routines', 'review', 'health', 'actions', 'labs', 'aliases', 'customExercises'] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
const empty = (v: unknown) => v == null || (isObj(v) && !Object.keys(v).length);
const TARGET_KEYS = ['cal', 'protein', 'carb', 'fat', 'sugarMax', 'fiberMin'] as const;
/** Targets nobody edited: the app's defaults count as none, so a backup's targets come in after an erase. */
const isDefaultTargets = (t: unknown) => isObj(t) && TARGET_KEYS.every((k) => t[k] === (DEFAULT_TARGETS as unknown as Obj)[k]);
const CHECKED: Record<string, (raw: unknown) => { items: unknown[]; errors: string[] }> = { plan: validatePlan, foodPrefs: validateFoodPrefs };

export const MAX_BACKUP_CHARS = 20_000_000;
const refuse = (why: string) => ({ error: `This is not a macro backup: ${why}.` });
const isList = (v: unknown) => Array.isArray(v) && v.every(isObj);   // every row an object (a null is odd)

/** The backup, or why it is refused (never an exception). A macro export is an object with `version: 1`, a `days` list of day objects, and every other list a list of objects (or null). */
export function readBackup(text: string): { backup: Obj } | { error: string } {
  if (text.length > MAX_BACKUP_CHARS) return { error: 'This file is too large to be a macro backup (over 20 MB).' };
  let o: unknown;
  try { o = JSON.parse(text); } catch { return refuse('the file is not JSON'); }
  if (!isObj(o) || typeof o.version !== 'number' || !Array.isArray(o.days)) return refuse('it has no version and days list');
  if (o.version !== 1) return { error: `This backup is version ${o.version}; this app restores version 1.` };
  const badDay = o.days.findIndex((d) => !isObj(d) || typeof d.date !== 'string' || !Array.isArray(d.meals) || !Array.isArray(d.training) || !isObj(d.weight));
  if (badDay >= 0) return refuse(`day #${badDay + 1} is missing its date, meals, training or weight`);
  for (const k of ['foods', 'composites', ...LISTS]) if (o[k] != null && !isList(o[k])) return refuse(`'${k}' is not a list of records`);
  for (const f of (o.foods as Obj[] | null) ?? []) if (typeof f.key !== 'string' || !isObj(f.macros)) return refuse('a food has no name or numbers');
  for (const c of (o.composites as Obj[] | null) ?? []) if (typeof c.key !== 'string' || typeof c.expands !== 'string') return refuse('a standard meal has no name or ingredients');
  return { backup: o };
}

const keyOf = (it: Item) => norm(it.id ?? it.name ?? JSON.stringify(it));
const nameOf = (it: Item) => String(it.name ?? it.title ?? it.id ?? 'item');

/** Add what is new; where both sides have the item, the higher `rev` wins; otherwise the phone's stays and a difference is listed. */
function mergeList(label: string, have: Item[], file: Item[]) {
  const out = [...have], conflicts: string[] = [];
  let added = 0, updated = 0;
  for (const f of file) {
    const i = out.findIndex((x) => keyOf(x) === keyOf(f));
    if (i < 0) { out.push(f); added++; continue; }
    const h = out[i]!;
    if (same(h, f)) continue;
    if (typeof h.rev === 'number' && typeof f.rev === 'number' && f.rev > h.rev) { out[i] = f; updated++; }
    else if (!(typeof h.rev === 'number' && typeof f.rev === 'number' && f.rev < h.rev)) conflicts.push(`kept your ${label} '${nameOf(h)}': the file has a different version`);
  }
  return { out, added, updated, conflicts };
}

const ids = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x);
/** Favourite exercise ids: the phone's, then the file's new ones (set union; none removed), as stored rows. */
function mergeFavourites(phone: unknown, file: unknown) {
  const have = ids(phone), fresh = [...new Set(ids(file))].filter((id) => !have.includes(id));
  return { rows: [...have, ...fresh].map((id) => ({ id })), added: fresh.length };
}

const cal = (f: Food) => `${f.macros.cal} cal/${f.per === 'g' ? 'g' : 'unit'}`;

/** What restoring `file` into `phone` (this phone's own export) would do. `apply` is what to hand to the app's own importers. */
export function planRestore(phone: Obj, file: Obj, opts: { backupTargets?: boolean; deleted?: (storedList: string) => string[] } = {}) {
  const checked = checkDays(file.days as unknown[]);
  const phoneDays = (phone.days as Day[]) ?? [], clean = cleanWeights(checked.days);
  const m = mergeDays(phoneDays, clean.days);
  const lines: string[] = [`In the file: ${clean.days.length} days · ${clean.days.reduce((n, d) => n + d.meals.length, 0)} meals.`];
  const conflicts = [...m.conflicts], kept: string[] = [], notRestored: string[] = [...checked.refused];
  const news = [`${m.added} days added`, `${m.merged} merged`, `${m.newMeals} new meals`];
  // foods: only new keys come in; a different food under a key the phone has stays as it is
  const have = new Map(((phone.foods as Food[]) ?? []).map((f) => [norm(f.key), f]));
  const foods = ((file.foods as Food[]) ?? []).filter((f) => {
    const h = have.get(norm(f.key));
    if (h && !same(h.macros, f.macros)) conflicts.push(`kept your ${h.key}: ${cal(h)} vs file ${cal(f)}${h.macros.cal === f.macros.cal ? ' (other numbers differ)' : ''}`);
    return !h;
  });
  const haveC = new Map(((phone.composites as Composite[]) ?? []).map((c) => [norm(c.key), c]));
  const composites = ((file.composites as Composite[]) ?? []).filter((c) => {
    const h = haveC.get(norm(c.key));
    if (h && h.expands !== c.expands) conflicts.push(`kept your ${h.key}: '${h.expands}' vs file '${c.expands}'`);
    return !h;
  });
  news.push(`${foods.length} new foods`, `${composites.length} new standard meals`);
  const lists: Record<string, Item[]> = {};
  /** What the owner deleted on this phone since the backup stays deleted: those items are left out and named. */
  const dropDeleted = (name: string, items: Item[]): Item[] => {
    const gone = new Set((opts.deleted?.(STORED[name] ?? name) ?? []).map(norm));
    return items.filter((it) => {
      if (!gone.has(norm(name === 'aliases' ? it.name : it.id))) return true;
      notRestored.push(`not restored: ${nameOf(it)} (${name}: deleted on this phone since the backup)`);
      return false;
    });
  };
  for (const name of LISTS) {
    const f = dropDeleted(name, (file[name] as Item[] | null) ?? []);
    if (!f.length) continue;
    const r = mergeList(name, (phone[name] as Item[]) ?? [], f);
    lines.push(`${name}: ${f.length} in the file`);
    news.push(`${r.added} new ${name}${r.updated ? `, ${r.updated} newer` : ''}`);
    conflicts.push(...r.conflicts);
    if (r.added || r.updated) lists[name] = r.out;
  }
  const favs = mergeFavourites(phone.favourites, dropDeleted('favourites', ids(file.favourites).map((id) => ({ id }))).map((x) => x.id));
  if (favs.added) { lists.favourites = favs.rows; news.push(`${favs.added} new favourites`); }
  const singles: Obj = {};
  const phoneHasTargets = !empty(phone.targets) && !isDefaultTargets(phone.targets);
  const take = (name: string) => {   // plan and food preferences are checked the way their screens check them
    const bad = CHECKED[name]?.([file[name]]).errors[0];
    if (bad) notRestored.push(`not restored: your ${name} (${bad})`); else singles[name] = file[name];
  };
  for (const name of ['plan', 'foodPrefs', 'context'] as const) {
    if (empty(file[name])) continue;
    if (empty(phone[name])) { take(name); news.push(`your ${name}`); }
    else if (!same(phone[name], file[name])) kept.push(`kept your ${name}`);
  }
  // targets and the profile they came from go together; a phone with only the default targets counts as having none
  if (!empty(file.targets)) {
    if (!phoneHasTargets || opts.backupTargets) {
      singles.targets = file.targets; if (!empty(file.profile)) singles.profile = file.profile;
      news.push('your targets');
    } else if (!same(phone.targets, file.targets)) kept.push('kept your targets');
  } else if (!empty(file.profile) && empty(phone.profile)) { singles.profile = file.profile; news.push('your profile'); }
  const targetsDiffer = !empty(file.targets) && phoneHasTargets && !same(phone.targets, file.targets);
  if (file.session) notRestored.push('a workout in progress');
  if (isObj(file.kept) && Object.keys(file.kept).length) notRestored.push(`${Object.keys(file.kept).length} damaged-data copies`);
  return {
    lines, news, conflicts, kept, notRestored, warnings: clean.warnings, targetsDiffer: targetsDiffer && !opts.backupTargets,
    apply: { days: clean.days, foods, composites, lists, singles },
  };
}
export type RestorePlan = ReturnType<typeof planRestore>;

type Applier = { importDays: (d: Day[]) => { added: number; merged: number; newMeals: number }; importFoods: (f: Food[], c: Composite[]) => { saved: number; dropped: string[] };
  restoreLists: (i: { lists: Record<string, unknown[]>; singles: Obj }) => { saved: string[]; errors: string[] } };

/** Hand the plan to the app's own importers, step by step; returns one line to show. A step that throws stops the restore and the line says what was saved before it (never a silent half-restore). */
export function applyRestore(app: Applier, p: RestorePlan): string {
  const done: string[] = [], notes: string[] = [];
  try {
    const d = app.importDays(p.apply.days);
    done.push(`${d.added} days added, ${d.merged} merged, ${d.newMeals} new meals`);
    const f = app.importFoods(p.apply.foods, p.apply.composites);
    done.push(`${f.saved} foods and meals`); notes.push(...f.dropped);
    const r = app.restoreLists({ lists: p.apply.lists, singles: p.apply.singles });
    if (r.saved.length) done.push(r.saved.join(', '));
    notes.push(...r.errors.map((e) => `Not restored — ${e}`));
  } catch (e) {
    return `Restore stopped: ${(e as Error).message}. Saved before it stopped: ${done.length ? done.join('; ') : 'nothing'}.`;
  }
  return [`Restored: ${done.join('; ')}.`, ...notes].join(' ');
}
