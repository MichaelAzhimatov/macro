// 0.1 data model — the shapes every block shares; no logic lives here

/** The six numbers we track, in kcal and grams. */
export interface Macros {
  cal: number;
  protein: number;
  carb: number;
  fat: number;
  sugar: number;
  fiber: number;
}

/** Where a food's numbers came from, most trusted first. */
export type Provenance = 'label' | 'measured' | 'usda' | 'reference';

/** One row of a food table. Macros are per gram (or ml) or per unit. */
export interface Food {
  key: string;            // lowercase name the parser matches, e.g. "chicken thigh"
  per: 'g' | 'unit';
  macros: Macros;
  source: Provenance;
  aliases?: string[];     // other names for the same food, e.g. a brand ("chobani")
  bare?: number;          // grams assumed when named without a quantity ("tomato")
  note?: string;
  rev?: number;           // bumped on each edit (sync)
  fdc_id?: number;        // USDA FoodData Central id, when the numbers came from there
  barcode?: string;       // digits only, as printed (UPC/EAN)
}

/** A named standard meal that expands to an ingredient list. */
export interface Composite {
  key: string;            // e.g. "regular lunch"
  expands: string;        // e.g. "230g chicken thigh + 200g quinoa + tomato"
  rev?: number;
}

export interface Meal extends Macros {
  id?: string;            // identity for sync; always set on anything read from the store
  rev?: number;           // bumped on each edit; the higher rev wins a conflict
  at: string | null;      // "HH:MM"
  name: string;           // always the expanded ingredient list
  q: number;              // % of calories itemised from known foods (0–100)
}

/** One set. The third item is the set's own id, made when the set is created and never changed, so concurrent edits and deletes
 *  of sets on two phones reach the right set whatever its position. */
export type SetEntry = [weight: number, reps: number, id?: string];

export interface Exercise {
  id?: string;
  rev?: number;
  at: string | null;
  exercise: string;       // the exact library name (so history resolves to the same exercise)
  variant?: string;       // optional qualifier, e.g. "tempo" or "neutral grip"
  sets: SetEntry[];
}

export interface Session {
  name: string;
  start: string | null;
  end: string | null;
  minutes: number | null;
}

export interface Day {
  date: string;           // "YYYY-MM-DD"
  weight: { lb: number | null; at: string | null };
  sleep: { bed: string | null; wake: string | null; hours: number | null };
  meals: Meal[];
  session: Session | null;
  training: Exercise[];
  body: Record<string, number>;   // measurement sites -> number
  bodyAt: string | null;          // "HH:MM" the body measurements were taken
  notes: string;
  deleted: string[];       // ids of deleted meals and exercises (tombstones, so a delete survives sync)
  revs: Revs;             // one revision counter per group of fields; the higher wins a conflict
}

export type Revs = { weight: number; sleep: number; body: number; session: number; notes: number };

/** Daily targets. Guardrail thresholds are derived from these, never hard-coded. */
export interface Targets {
  cal: number;
  protein: number;
  carb: number;
  fat: number;
  sugarMax: number;
  fiberMin: number;
}

export const ZERO: Macros = { cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 };
