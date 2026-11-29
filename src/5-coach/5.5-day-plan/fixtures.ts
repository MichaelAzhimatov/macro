// 5.5 day-plan — made-up food tables for tests (macros per gram, or per unit)
import type { Food, Macros } from '../../0-core/0.1-data-model';

const m = (cal: number, protein: number, carb: number, fat: number, sugar = 0, fiber = 0): Macros => ({ cal, protein, carb, fat, sugar, fiber });
const g = (key: string, macros: Macros, extra: Partial<Food> = {}): Food => ({ key, per: 'g', macros, source: 'reference', ...extra });
const u = (key: string, macros: Macros, extra: Partial<Food> = {}): Food => ({ key, per: 'unit', macros, source: 'reference', ...extra });

export const BALANCED: Food[] = [
  g('chicken breast', m(1.65, 0.31, 0, 0.036)),
  g('greek yogurt', m(0.97, 0.1, 0.036, 0.05, 0.036), { micros: { calcium: 1.1 } }),
  u('egg', m(72, 6.3, 0.4, 4.8), { aliases: ['eggs'] }),
  g('rice', m(1.3, 0.027, 0.28, 0.003, 0, 0.004)),
  g('oats', m(3.89, 0.169, 0.66, 0.069, 0.01, 0.106), { micros: { iron: 0.047 } }),
  g('olive oil', m(8.84, 0, 0, 1)),
  g('broccoli', m(0.34, 0.028, 0.066, 0.004, 0.017, 0.026), { micros: { vitC: 0.89 } }),
  u('orange', m(62, 1.2, 15.4, 0.2, 12, 3.1), { micros: { vitC: 70 } }),
];

export const VEGAN: Food[] = [
  g('tofu', m(1.44, 0.17, 0.03, 0.09, 0, 0.02)),
  g('lentils', m(1.16, 0.09, 0.2, 0.004, 0.02, 0.08)),
  g('tempeh', m(1.93, 0.2, 0.08, 0.11, 0, 0.05)),
  g('rice', m(1.3, 0.027, 0.28, 0.003, 0, 0.004)),
  g('oats', m(3.89, 0.169, 0.66, 0.069, 0.01, 0.106)),
  g('peanut butter', m(5.88, 0.25, 0.2, 0.5, 0.09, 0.06)),
  g('spinach', m(0.23, 0.029, 0.036, 0.004, 0.004, 0.022), { micros: { vitC: 0.28, iron: 0.027 } }),
];

export const TARGETS = { cal: 2000, protein: 140, carb: 210, fat: 65, sugarMax: 60, fiberMin: 25 };

/** Shaped like a real bread-heavy table: breads per g, eggs and bananas per unit, lean meats, small fats. */
export const BREADY: Food[] = [
  g('bread', m(2.65, 0.09, 0.49, 0.032, 0.05, 0.027)),
  g('bagel', m(2.57, 0.1, 0.5, 0.016, 0.06, 0.02)),
  g('ciabatta', m(2.7, 0.09, 0.5, 0.035, 0.02, 0.02)),
  u('egg', m(72, 6.3, 0.4, 4.8), { aliases: ['eggs'] }),
  u('banana', m(105, 1.3, 27, 0.4, 14, 3.1)),
  g('chicken breast', m(1.65, 0.31, 0, 0.036)),
  g('lean beef', m(1.37, 0.21, 0, 0.05)),
  g('cottage cheese', m(0.98, 0.11, 0.034, 0.043, 0.027)),
  g('avocado', m(1.6, 0.02, 0.085, 0.147, 0.007, 0.067)),
  g('chia seeds', m(4.86, 0.17, 0.42, 0.31, 0, 0.34)),
];
export const BIG = { cal: 2900, protein: 170, carb: 300, fat: 85, sugarMax: 60, fiberMin: 30 };
