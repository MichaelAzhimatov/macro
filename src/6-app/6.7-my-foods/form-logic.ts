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

/** A Food ready to save, or the first problem in plain words (1.2's own checks included). */
export function toFood(v: FormValues, old?: Food): { food: Food } | { error: string } {
  const key = v.key.trim().toLowerCase();
  if (!key) return { error: 'Give the food a name.' };
  const macros = {} as Macros;
  for (const m of NUMS) {
    const x = v[m].trim() === '' ? 0 : Number(v[m]);
    if (!Number.isFinite(x)) return { error: `${m} is not a number.` };
    macros[m] = v.per === 'g' ? x / 100 : x;
  }
  const bare = v.per === 'g' && v.bare.trim() !== '' ? Number(v.bare) : undefined;
  if (bare !== undefined && !(bare > 0 && Number.isFinite(bare))) return { error: 'Bare grams must be a number above 0.' };
  const aliases = v.aliases.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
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
