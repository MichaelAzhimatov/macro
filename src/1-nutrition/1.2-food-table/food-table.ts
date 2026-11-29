// 1.2 food-table — the source of truth for every number: validated lookups (keys and aliases), longest-first
import { MICRO_KEYS, type Composite, type Food } from '../../0-core/0.1-data-model';

export interface FoodTable {
  foods: Map<string, Food>;  // every key and alias -> its food
  composites: Map<string, string>;
  compositeKeys: string[];   // longest first
  gramKeys: string[];        // per-gram foods, longest first
  unitKeys: string[];        // per-unit foods, longest first
}

/** Size limits: a food is a short label, never a place to store bulk. */
const MAX_NAME = 80, MAX_ALIASES = 20, MAX_NOTE = 500;

const longestFirst = (a: string, b: string) => b.length - a.length || a.localeCompare(b);
const norm = (s: string) => s.trim().toLowerCase();
const isName = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';

/** Why a micros object is not acceptable, or null: known keys only, finite values of 0 or more (an unknown value is a missing key, never null). */
function microsError(m: unknown): string | null {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'micros must be an object';
  for (const [k, v] of Object.entries(m)) {
    if (!(MICRO_KEYS as readonly string[]).includes(k)) return `has an unknown nutrient (${k})`;
    if (!Number.isFinite(v) || (v as number) < 0) return `has invalid ${k} (${v})`;
  }
  return null;
}

/** Why this food cannot go in the table (given the names already taken), or null. */
function foodError(f: Food, seen: Set<string>): string | null {
  if (!isName(f.key)) return 'food table: a food has no key';
  const who = `food table: "${f.key.slice(0, 40)}"`;
  if (f.key.length > MAX_NAME) return `${who} key is longer than ${MAX_NAME} characters`;
  if (f.per !== 'g' && f.per !== 'unit') return `${who} has invalid per (${f.per})`;
  if (!f.macros || typeof f.macros !== 'object') return `${who} has no macros`;
  for (const [name, v] of Object.entries(f.macros)) {
    if (!Number.isFinite(v)) return `${who} has invalid ${name} (${v})`;
    if (v < 0) return `${who} has negative ${name} (${v})`;
  }
  if (f.unit_g !== undefined && !(Number.isFinite(f.unit_g) && f.unit_g > 0)) return `${who} has invalid unit_g (${f.unit_g})`;
  const bad = f.micros === undefined ? null : microsError(f.micros);
  if (bad) return `${who} ${bad}`;
  if (f.ref !== undefined) {   // the confirmed USDA look-alike: its numbers are estimates
    const r = f.ref as Partial<NonNullable<Food['ref']>> | null;
    if (!r || typeof r !== 'object' || !(Number.isInteger(r.fdcId) && r.fdcId! > 0) || !isName(r.name)) return `${who} ref needs an fdcId and a name`;
    const refBad = microsError(r.micros);
    if (refBad) return `${who} ref ${refBad}`;
  }
  if (f.bare !== undefined && !(Number.isFinite(f.bare) && f.bare > 0)) return `${who} has invalid bare (${f.bare})`;
  if (f.aliases !== undefined && !(Array.isArray(f.aliases) && f.aliases.every(isName))) {
    return `${who} aliases must be an array of non-empty strings`;
  }
  if (f.aliases && f.aliases.length > MAX_ALIASES) return `${who} has more than ${MAX_ALIASES} aliases`;
  if (f.aliases?.some((a) => a.length > MAX_NAME)) return `${who} alias is longer than ${MAX_NAME} characters`;
  if (f.note !== undefined && typeof f.note !== 'string') return `${who} note must be text`;
  if (f.note !== undefined && f.note.length > MAX_NOTE) return `${who} note is longer than ${MAX_NOTE} characters`;
  if (f.fdc_id !== undefined && !(Number.isInteger(f.fdc_id) && f.fdc_id > 0)) return `${who} has an invalid fdc_id`;
  if (f.barcode !== undefined && !(typeof f.barcode === 'string' && /^\d{6,14}$/.test(f.barcode))) return `${who} has an invalid barcode (6 to 14 digits)`;
  const own = new Set<string>();
  for (const n of [f.key, ...(f.aliases ?? [])].map(norm)) {
    if (seen.has(n) || own.has(n)) return `food table: duplicate key "${n}"`;
    own.add(n);
  }
  return null;
}

const compositeError = (c: Composite, seen: Set<string>): string | null => {
  if (!isName(c.key) || !isName(c.expands)) return 'food table: a composite needs a key and an expansion';
  return seen.has(norm(c.key)) ? `food table: duplicate key "${norm(c.key)}"` : null;
};

/** Keep every good food and composite, drop the rest, and say why. For starting the app with what works. */
export function validateFoods(foods: Food[], composites: Composite[]) {
  const seen = new Set<string>();
  const errors: string[] = [];
  const keptFoods = foods.filter(f => {
    const err = foodError(f, seen);
    if (err) errors.push(err);
    else [f.key, ...(f.aliases ?? [])].forEach(n => seen.add(norm(n)));
    return !err;
  });
  const keptComposites = composites.filter(c => {
    const err = compositeError(c, seen);
    if (err) errors.push(err);
    else seen.add(norm(c.key));
    return !err;
  });
  return { foods: keptFoods, composites: keptComposites, errors };
}

/** Build a table, or throw an Error naming the first problem (a bad entry is a programmer error here). */
export function makeTable(foods: Food[], composites: Composite[]): FoodTable {
  const { foods: ok, composites: okC, errors } = validateFoods(foods, composites);
  if (errors.length) throw new Error(errors[0]);
  const foodMap = new Map<string, Food>();
  for (const f of ok) for (const n of [f.key, ...(f.aliases ?? [])]) foodMap.set(norm(n), f);
  const compMap = new Map(okC.map(c => [norm(c.key), c.expands] as const));
  const keysOf = (per: Food['per']) =>
    [...foodMap].filter(([, f]) => f.per === per).map(([k]) => k).sort(longestFirst);
  return {
    foods: foodMap,
    composites: compMap,
    compositeKeys: [...compMap.keys()].sort(longestFirst),
    gramKeys: keysOf('g'),
    unitKeys: keysOf('unit'),
  };
}
