// 5.5 day-plan — sorts the user's foods into roles (protein, carb, fat, produce) and builds one meal's closer grid
import type { Food } from '../../0-core/0.1-data-model';
import type { GridItem } from '../../1-nutrition/1.5-closer';

export type Role = 'protein' | 'carb' | 'fat' | 'produce';
export type Roles = Record<Role, Food[]>;

/** Steps per role: grams for per-gram foods (fats in small steps), counts for per-unit foods. 0 = leave it out. */
const STEPS: Record<Role, number[]> = { protein: [0, 50, 100, 150, 200], carb: [0, 50, 100, 150, 200], produce: [0, 50, 100, 150, 200], fat: [0, 5, 10, 15, 20] };
const UNITS = [0, 1, 2, 3];
/** How many foods of each role go into one meal's grid (6 in all keeps the search fast). */
const PER_MEAL: Record<Role, number> = { protein: 2, carb: 2, fat: 1, produce: 1 };

const share = (f: Food, k: 'protein' | 'carb' | 'fat') => (f.macros.cal > 0 ? (f.macros[k] * (k === 'fat' ? 9 : 4)) / f.macros.cal : 0);

/** First match wins: light, fibrous food is produce; then protein-rich, fat-rich, carb-rich. Anything else is not used. */
export function roleOf(f: Food): Role | null {
  if (f.per === 'g' ? f.macros.cal <= 0.6 : f.macros.fiber >= 2 && f.macros.cal <= 120) return 'produce';
  if (share(f, 'protein') >= 0.25) return 'protein';
  if (share(f, 'fat') >= 0.5) return 'fat';
  return share(f, 'carb') >= 0.4 ? 'carb' : null;
}

const words = (f: Food) => [f.key, ...(f.aliases ?? [])].map((s) => s.toLowerCase());
/** False when any avoid word (or food key) appears in the food's key or aliases, as a whole word. */
export function allowed(f: Food, avoid: string[]): boolean {
  const names = words(f);
  return !avoid.some((a) => { const w = a.trim().toLowerCase(); return w && names.some((n) => n === w || new RegExp(`\\b${w.replace(/[^a-z0-9 ]/g, '')}\\b`).test(n)); });
}

/** Foods by role; cheaper first when prices are known (unpriced last), else by key, so the plan is always the same. */
export function roles(foods: Food[], prices: Record<string, number>): Roles {
  const price = (f: Food) => prices[f.key] ?? Infinity;
  const sorted = [...foods].sort((a, b) => price(a) - price(b) || a.key.localeCompare(b.key));
  const out: Roles = { protein: [], carb: [], fat: [], produce: [] };
  for (const f of sorted) { const r = roleOf(f); if (r) out[r].push(f); }
  return out;
}

/** Meal `n`'s grid: the role lists rotated by n, so the day is not one food. */
export function mealGrid(r: Roles, n: number): GridItem[] {
  return (Object.keys(PER_MEAL) as Role[]).flatMap((role) => {
    const list = r[role], take = Math.min(PER_MEAL[role], list.length);
    return Array.from({ length: take }, (_, i) => list[(n * take + i) % list.length]!)
      .map((f) => ({ key: f.key, qty: f.per === 'unit' ? UNITS : STEPS[role] }));
  });
}
