// 6.7 my-foods — pure form logic: label numbers (per 100 g or per item) to and from a Food
import type { Food, Macros, Provenance } from '../../0-core/0.1-data-model';
import { validateFoods } from '../../1-nutrition/1.2-food-table';

const NUMS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const;

export interface FormValues {
  key: string; aliases: string; per: 'g' | 'unit'; source: Provenance; bare: string;
  cal: string; protein: string; carb: string; fat: string; sugar: string; fiber: string;
}

export const blankForm = (key = ''): FormValues =>
  ({ key, aliases: '', per: 'g', source: 'label', bare: '', cal: '', protein: '', carb: '', fat: '', sugar: '', fiber: '' });

/** "usda" is set only by the USDA import; keep it when editing a food that already has it. */
export const sourceOptions = (old?: Food): Provenance[] =>
  old?.source === 'usda' ? ['label', 'measured', 'reference', 'usda'] : ['label', 'measured', 'reference'];

const clean = (x: number) => String(+x.toFixed(4));

export function fromFood(f: Food): FormValues {
  const k = f.per === 'g' ? 100 : 1;   // the user types label numbers, stored per gram
  const n = Object.fromEntries(NUMS.map((m) => [m, clean(f.macros[m] * k)])) as Record<(typeof NUMS)[number], string>;
  return { key: f.key, aliases: (f.aliases ?? []).join(', '), per: f.per, source: f.source, bare: f.bare ? String(f.bare) : '', ...n };
}

const PLAIN = /^-?(\d+(\.\d*)?|\.\d+)$/;   // plain decimals only: no hex, exponent, plus sign or comma
const six = (x: number) => Number(x.toPrecision(6));
const squash = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** A Food ready to save, or the first problem in plain words (1.2's own checks included). */
export function toFood(v: FormValues, old?: Food): { food: Food } | { error: string } {
  const key = squash(v.key);
  if (!key) return { error: 'Give the food a name.' };
  const shown = old ? fromFood(old) : null;
  const macros = {} as Macros;
  for (const m of NUMS) {
    const typed = v[m].trim();
    if (typed !== '' && !PLAIN.test(typed)) return { error: `${m} is not a number.` };
    const x = typed === '' ? 0 : Number(typed);
    if (x < 0) return { error: `negative ${m} (${typed}) is not allowed.` };
    const unchanged = old && old.per === v.per && shown![m] === v[m];   // keep the exact stored value
    macros[m] = unchanged ? old.macros[m] : six(v.per === 'g' ? x / 100 : x);
  }
  const bareText = v.bare.trim();
  const bare = v.per === 'g' && bareText !== '' ? Number(bareText) : undefined;
  if (bareText !== '' && v.per === 'g' && !(PLAIN.test(bareText) && bare! > 0)) return { error: 'Bare grams must be a number above 0.' };
  const aliases = v.aliases.split(',').map(squash).filter(Boolean);
  if (v.source === 'usda' && old?.source !== 'usda') return { error: 'usda is set only by the USDA import.' };
  const food: Food = {
    key, per: v.per, macros, source: v.source,
    ...(bare ? { bare } : {}), ...(aliases.length ? { aliases } : {}), ...(old?.note ? { note: old.note } : {}),
  };
  const [first] = validateFoods([food], []).errors;
  return first ? { error: first.replace('food table: ', '') } : { food };
}

const g1 = (x: number) => +x.toFixed(1);

export function listLine(f: Food): string {
  const k = f.per === 'g' ? 100 : 1;
  return `${Math.round(f.macros.cal * k)} cal · ${g1(f.macros.protein * k)} g protein · per ${f.per === 'g' ? '100 g' : 'item'}`;
}

export function filterFoods(foods: Food[], query: string): Food[] {
  const q = query.trim().toLowerCase();
  return q ? foods.filter((f) => [f.key, ...(f.aliases ?? [])].some((n) => n.toLowerCase().includes(q))) : foods;
}
