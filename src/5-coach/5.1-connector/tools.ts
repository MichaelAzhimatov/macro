// 5.1 connector — the tools Claude can call: thin wrappers over 1.x and 3.x, with the same validators the app uses
import { emptyDay, newId, type Composite, type Day, type Food } from '../../0-core/0.1-data-model';
import { itemsOfRows, normKey, rowsOfItems, stampRow, type Row } from '../../0-core/0.2-storage-sync';
import { allRows, getRow, MergeConflictError, putRows } from '../../0-core/0.4-sync-server';
import { price } from '../../1-nutrition/1.1-parser';
import { validateFoods } from '../../1-nutrition/1.2-food-table';
import { dayTotals, itemisedShare, remaining } from '../../1-nutrition/1.3-day-totals';
import { guardrails } from '../../1-nutrition/1.4-guardrails';
import { closers, type GridItem } from '../../1-nutrition/1.5-closer';
import { reviewData } from '../../3-progress/3.3-review-data';
import { validateReviewItems } from '../../3-progress/3.4-review-items';
import { validateHealth } from '../../3-progress/3.5-health';
import { validateActions } from '../../3-progress/3.6-action-items';
import { loadDay, loadDays, loadTable, loadTargets, modify, modifyDay as modifyDayRows, stampedFoods, ToolError, type Ctx } from './context';

type Args = Record<string, unknown>;
export interface Tool {
  name: string; description: string; write: boolean;
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[] };
  run(args: Args, c: Ctx): Promise<unknown>;
}
export { ToolError };

const str = (a: Args, k: string, max = 500): string => {
  const v = a[k];
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new ToolError(`${k} must be 1-${max} characters of text`);
  return v.trim();
};
const optTime = (a: Args, c: Ctx): string => {
  const v = a.at ?? c.time;
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new ToolError('at must be HH:MM (24 hour)');
  return v;
};
const plainObject = (v: unknown, what: string): Args => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ToolError(`${what} must be an object`);
  return v as Args;
};
const MACRO_KEYS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const;
const SOURCES = ['label', 'measured', 'usda', 'reference'];
/** Copy only the fields a Food has, so nothing else the caller sent is ever stored. */
function pickFood(raw: unknown): Food {
  const f = plainObject(raw, 'food');
  const m = plainObject(f.macros, 'food.macros');
  if (!MACRO_KEYS.every((k) => typeof m[k] === 'number')) throw new ToolError(`food.macros needs numbers for ${MACRO_KEYS.join(', ')}`);
  if (!SOURCES.includes(f.source as string)) throw new ToolError(`food.source must be one of ${SOURCES.join(', ')}`);
  return {
    key: f.key as string, per: f.per as Food['per'], source: f.source as Food['source'],
    macros: Object.fromEntries(MACRO_KEYS.map((k) => [k, m[k]])) as unknown as Food['macros'],
    ...(f.bare === undefined ? {} : { bare: f.bare as number }),
    ...(f.aliases === undefined ? {} : { aliases: f.aliases as string[] }),
    ...(f.note === undefined ? {} : { note: f.note as string }),
    ...(f.fdc_id === undefined ? {} : { fdc_id: f.fdc_id as number }),
    ...(f.barcode === undefined ? {} : { barcode: f.barcode as string }),
  };
}
const LISTS = { review: validateReviewItems, health: validateHealth, action: validateActions } as const;
const LIST_NAME = { review: 'review', action: 'actions' } as const;   // health is rows (DATA.md §9), like the phone's own lists
type ListKind = keyof typeof LISTS;

/** Foods the closer may combine until the owner has settings of their own; only those in the food table are used. */
export const DEFAULT_GRID: GridItem[] = [
  { key: 'chicken breast', qty: [0, 100, 150, 200] }, { key: 'rice', qty: [0, 100, 150, 200] },
  { key: 'greek yogurt', qty: [0, 150, 200, 300] }, { key: 'oats', qty: [0, 40, 80] },
  { key: 'egg', qty: [0, 1, 2, 3] }, { key: 'banana', qty: [0, 1, 2] },
];

const modifyDay = (c: Ctx, change: (d: Day) => void) => modifyDayRows(c.db, c.date, change);
const list = async (c: Ctx, kind: ListKind) => kind === 'health' ? itemsOfRows('health', { health_entries: await allRows(c.db, 'health_entries') }) : ((await getRow(c.db, 'list', LIST_NAME[kind]))?.value as unknown[] | undefined) ?? [];

/** Add or replace one health entry as a row, stamped like a phone's edit; the table merges it by the one rule. The count is the live entries after. */
async function saveHealth(c: Ctx, item: Args & { id: string }): Promise<number> {
  const stored = await allRows(c.db, 'health_entries');
  const checked = validateHealth([...itemsOfRows('health', { health_entries: stored }).filter((x) => (x as { id: string }).id !== item.id), item]);
  if (checked.errors.length) throw new ToolError('item not saved', { problems: checked.errors });
  const want = rowsOfItems('health', [checked.items.find((x) => x.id === item.id)! as never])[0]![1];
  try {
    const { rejected } = await putRows(c.db, 'health_entries', [stampRow(want, stored.find((r) => r.id === item.id) as Row | undefined)]);
    if (rejected.length) throw new ToolError(`item not saved: ${rejected[0]!.reason}`, { rejected });
  } catch (e) {
    if (e instanceof MergeConflictError) throw new ToolError('not saved: the log kept changing under me, try again');
    throw e;
  }
  return itemsOfRows('health', { health_entries: await allRows(c.db, 'health_entries') }).length;
}

export const TOOLS: Tool[] = [
  {
    name: 'log_meal', write: true,
    description: 'Log what the owner ate, e.g. "200g oats and 2 eggs". Priced by table lookup, no estimation. If any word is not a known food nothing is logged and the unmatched words are returned: ask the owner, or add_food first.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, at: { type: 'string', description: 'HH:MM, default now' } }, required: ['text'] },
    async run(a, c) {
      const r = price(str(a, 'text'), await loadTable(c.db));
      if (r.unmatched.length) throw new ToolError('not logged: some words are not in the food table', { unmatched: r.unmatched });
      const meal = { id: newId(), rev: 0, at: optTime(a, c), name: r.label, ...r.macros, q: 100 };
      const day = await modifyDay(c, (d) => void d.meals.push(meal));
      return { logged: meal, used: r.used, totals: dayTotals(day) };
    },
  },
  {
    name: 'today', write: false,
    description: "Today's totals, what is left against targets, how much of the day was itemised (q), and any guardrail flags.",
    inputSchema: { type: 'object', properties: {} },
    async run(_a, c) {
      const targets = await loadTargets(c.db);
      const days = await loadDays(c.db, c.date, 35);
      const day = days.find((d) => d.date === c.date) ?? emptyDay(c.date);
      const totals = dayTotals(day);
      return { date: c.date, meals: day.meals, totals, remaining: remaining(totals, targets), targets, itemisedShare: itemisedShare(day), flags: guardrails(days, targets, c.date) };
    },
  },
  {
    name: 'closers', write: false,
    description: 'Top 3 foods combinations that land today inside every target.',
    inputSchema: { type: 'object', properties: {} },
    async run(_a, c) {
      const table = await loadTable(c.db);
      const grid = DEFAULT_GRID.filter((g) => table.foods.has(g.key));
      if (!grid.length) throw new ToolError('none of the default closer foods are in the food table');
      return closers(dayTotals(await loadDay(c.db, c.date)), await loadTargets(c.db), table, grid);
    },
  },
  {
    name: 'log_weight', write: true,
    description: "Record a weigh-in in pounds for today (overwrites today's weigh-in).",
    inputSchema: { type: 'object', properties: { lb: { type: 'number' }, at: { type: 'string' } }, required: ['lb'] },
    async run(a, c) {
      const lb = a.lb;
      if (typeof lb !== 'number' || !Number.isFinite(lb) || lb < 50 || lb > 700) throw new ToolError('lb must be a number from 50 to 700');
      const weight = { lb, at: optTime(a, c) };
      await modifyDay(c, (d) => { d.weight = weight; });
      return { date: c.date, weight };
    },
  },
  {
    name: 'add_food', write: true,
    description: 'Add or replace one food in the owner\'s food table. Macros are per gram (per "g") or per item (per "unit"); source is label, measured, usda or reference.',
    inputSchema: { type: 'object', properties: { food: { type: 'object', description: '{key, per, macros:{cal,protein,carb,fat,sugar,fiber}, source, bare?, aliases?, note?}' } }, required: ['food'] },
    async run(a, c) {
      const food = pickFood(a.food);
      const same = (k: string) => normKey(k) === normKey(String(food.key ?? ''));
      const table = await modify(c.db, 'foods', '', () => ({ foods: [] as Food[], composites: [] as Composite[], deleted: {} as Record<string, number> }), (t) => {
        const stored = t.foods.find((f) => same(f.key));   // the same food in another spelling: keep the spelling already stored
        const next = [...t.foods.filter((f) => !same(f.key)), stored ? { ...food, key: stored.key } : food];
        const checked = validateFoods(next, t.composites);
        if (checked.errors.length || checked.foods.length !== next.length) throw new ToolError('food not added', { problems: checked.errors });
        t.foods = next;
      }, stampedFoods);
      return { added: food.key, foodsInTable: table.foods.length };
    },
  },
  {
    name: 'review_data', write: false,
    description: 'Numbers for a progress review: intake vs targets, weight trend, training, over the last N days (default 14).',
    inputSchema: { type: 'object', properties: { window: { type: 'integer', minimum: 3, maximum: 90 } } },
    async run(a, c) {
      const w = a.window === undefined ? 14 : a.window;
      if (typeof w !== 'number' || !Number.isInteger(w) || w < 3 || w > 90) throw new ToolError('window must be a whole number of days from 3 to 90');
      return reviewData(await loadDays(c.db, c.date, w * 2 + 60), await loadTargets(c.db), c.date, w);
    },
  },
  {
    name: 'get_lists', write: false,
    description: 'The coach lists: review items, health entries (injuries, illnesses, protocols) and action items.',
    inputSchema: { type: 'object', properties: {} },
    async run(_a, c) { return { review: await list(c, 'review'), health: await list(c, 'health'), actions: await list(c, 'action') }; },
  },
  {
    name: 'save_item', write: true,
    description: 'Add or replace (by id) one review item, health entry or action item. An id is generated if missing. Refused if it does not validate.',
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['review', 'health', 'action'] }, item: { type: 'object' } }, required: ['kind', 'item'] },
    async run(a, c) {
      if (typeof a.kind !== 'string' || !Object.hasOwn(LISTS, a.kind)) throw new ToolError('kind must be review, health or action');
      const kind = a.kind as ListKind;
      const item = { id: crypto.randomUUID(), ...plainObject(a.item, 'item') } as Args & { id: string };
      if (kind === 'health') return { saved: item.id, count: await saveHealth(c, item) };
      const saved = await modify<unknown[]>(c.db, 'list', LIST_NAME[kind as 'review' | 'action'], () => [], (items) => {
        const checked = LISTS[kind]([...(items as { id: string }[]).filter((x) => x.id !== item.id), item]);
        if (checked.errors.length) throw new ToolError('item not saved', { problems: checked.errors });
        items.splice(0, items.length, ...checked.items);
      });
      return { saved: item.id, count: saved.length };
    },
  },
];

