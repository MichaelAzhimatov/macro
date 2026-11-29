// 6.12 settings-data — restoring a backup: read and check the file, compare it with this phone's export, and say what would come in. Nothing is ever deleted.
import type { Composite, Day, Food } from '../../0-core/0.1-data-model/index';
import { cleanWeights, mergeDays } from '../6.5-app-state/index';

type Obj = Record<string, unknown>;
type Item = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const LISTS = ['routines', 'review', 'health', 'actions', 'labs', 'aliases', 'customExercises'] as const;
const SINGLES = ['targets', 'profile', 'plan', 'foodPrefs', 'context'] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
const empty = (v: unknown) => v == null || (isObj(v) && !Object.keys(v).length);

/** The backup, or why it is refused. A macro export is an object with `version: 1`, a `days` list, and every other list a list (or null). */
export function readBackup(text: string): { backup: Obj } | { error: string } {
  let o: unknown;
  try { o = JSON.parse(text); } catch { return { error: 'This is not a macro backup: the file is not JSON.' }; }
  if (!isObj(o) || typeof o.version !== 'number' || !Array.isArray(o.days)) return { error: 'This is not a macro backup: it has no version and days list.' };
  if (o.version !== 1) return { error: `This backup is version ${o.version}; this app restores version 1.` };
  for (const k of ['foods', 'composites', ...LISTS]) if (o[k] != null && !Array.isArray(o[k])) return { error: `This is not a macro backup: '${k}' is not a list.` };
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

const cal = (f: Food) => `${f.macros.cal} cal/${f.per === 'g' ? 'g' : 'unit'}`;

/** What restoring `file` into `phone` (this phone's own export) would do. `apply` is what to hand to the app's own importers. */
export function planRestore(phone: Obj, file: Obj) {
  const phoneDays = (phone.days as Day[]) ?? [], clean = cleanWeights(file.days as Day[]);
  const m = mergeDays(phoneDays, clean.days);
  const lines: string[] = [`In the file: ${clean.days.length} days · ${clean.days.reduce((n, d) => n + d.meals.length, 0)} meals.`];
  const conflicts = [...m.conflicts], kept: string[] = [], notRestored: string[] = [];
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
  for (const name of LISTS) {
    const f = (file[name] as Item[] | null) ?? [];
    if (!f.length) continue;
    const r = mergeList(name, (phone[name] as Item[]) ?? [], f);
    lines.push(`${name}: ${f.length} in the file`);
    news.push(`${r.added} new ${name}${r.updated ? `, ${r.updated} newer` : ''}`);
    conflicts.push(...r.conflicts);
    if (r.added || r.updated) lists[name] = r.out;
  }
  const singles: Obj = {};
  for (const name of SINGLES) {
    if (empty(file[name])) continue;
    if (empty(phone[name])) { singles[name] = file[name]; news.push(`your ${name}`); }
    else if (!same(phone[name], file[name])) kept.push(`kept your ${name}`);
  }
  if (file.session) notRestored.push('a workout in progress');
  if (isObj(file.kept) && Object.keys(file.kept).length) notRestored.push(`${Object.keys(file.kept).length} damaged-data copies`);
  return {
    lines, news, conflicts, kept, notRestored, warnings: clean.warnings,
    apply: { days: clean.days, foods, composites, lists, singles },
  };
}
export type RestorePlan = ReturnType<typeof planRestore>;

/** Hand the plan to the app's own importers; returns one line to show. */
export function applyRestore(app: { importDays: (d: Day[]) => { added: number; merged: number; newMeals: number }; importFoods: (f: Food[], c: Composite[]) => { saved: number; dropped: string[] };
  restoreLists: (i: { lists: Record<string, unknown[]>; singles: Obj }) => { saved: string[]; errors: string[] } }, p: RestorePlan): string {
  const d = app.importDays(p.apply.days), f = app.importFoods(p.apply.foods, p.apply.composites), r = app.restoreLists({ lists: p.apply.lists, singles: p.apply.singles });
  return [`Restored: ${d.added} days added, ${d.merged} merged, ${d.newMeals} new meals, ${f.saved} foods and meals.`,
    ...(r.saved.length ? [`Also: ${r.saved.join(', ')}.`] : []), ...f.dropped, ...r.errors.map((e) => `Not restored — ${e}`)].join(' ');
}
