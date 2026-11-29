// 6.17 food-coach — the food preferences row the phone owns: meals a day, allergies, foods to avoid, last weekly check-in
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { asObj, isoDate, validateList } from '../../0-core/0.3-import-export/index';

export interface FoodPrefs { id: 'food-prefs'; meals: 3 | 4 | 5; allergies: string[]; avoid: string[]; lastCheckIn?: string }
export const DEFAULT_PREFS: FoodPrefs = { id: 'food-prefs', meals: 4, allergies: [], avoid: [] };

const words = (v: unknown, k: string): string[] => {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new Error(`${k} must be a list of words`);
  return v as string[];
};

export const validateFoodPrefs = (raw: unknown) => validateList<FoodPrefs>(raw, (r) => {
  const o = asObj(r);
  if (o.meals !== 3 && o.meals !== 4 && o.meals !== 5) throw new Error('meals must be 3, 4 or 5');
  const last = o.lastCheckIn === undefined ? {} : { lastCheckIn: isoDate(o, 'lastCheckIn')! };
  return { id: 'food-prefs', meals: o.meals, allergies: words(o.allergies, 'allergies'), avoid: words(o.avoid, 'avoid'), ...last };
});

export const loadFoodPrefs = (store: Store): FoodPrefs => store.loadList('foodPrefs', validateFoodPrefs)[0] ?? DEFAULT_PREFS;
export const saveFoodPrefs = (store: Store, p: FoodPrefs) => store.saveList('foodPrefs', [p], validateFoodPrefs);

/** A typed list: split on commas, semicolons or lines; trimmed, lower case, no repeats. */
export const parseList = (text: string) => [...new Set(text.split(/[,;\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
