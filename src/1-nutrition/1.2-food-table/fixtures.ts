// 1.2 food-table — made-up foods and composites for tests; invented numbers, no real data
import type { Composite, Food, Macros } from '../../0-core/0.1-data-model';

const m = (cal: number, protein: number, carb: number, fat: number, sugar = 0, fiber = 0): Macros =>
  ({ cal, protein, carb, fat, sugar, fiber });
const g = (key: string, macros: Macros, bare?: number): Food =>
  ({ key, per: 'g', macros, source: 'reference', ...(bare ? { bare } : {}) });
const u = (key: string, macros: Macros): Food => ({ key, per: 'unit', macros, source: 'label' });

export const FOODS: Food[] = [
  g('chicken thigh', m(2, 0.2, 0, 0.12)),
  g('chicken', m(1.5, 0.3, 0, 0.03)),
  g('quinoa', m(1.2, 0.04, 0.21, 0.02, 0, 0.03)),
  g('oats', m(3.8, 0.13, 0.66, 0.07, 0.01, 0.1)),
  g('milk', m(0.5, 0.03, 0.05, 0.02, 0.05)),
  g('greek yogurt', m(0.6, 0.1, 0.04, 0.003, 0.04)),
  g('olive oil', m(8.8, 0, 0, 1)),
  g('tomato', m(0.2, 0.01, 0.04, 0, 0.026, 0.012), 120),
  g('cucumber', m(0.15, 0.007, 0.036, 0.001, 0.017, 0.005), 100),
  g('rice', m(1.3, 0.027, 0.28, 0.003, 0, 0.004)),
  u('banana', m(105, 1.3, 27, 0.4, 14, 3.1)),
  u('egg', m(72, 6.3, 0.4, 4.8, 0.2)),
  u('pita', m(165, 5.5, 33, 0.7, 0.8, 1.3)),
  u('sardine', m(25, 2.9, 0, 1.4)),
  u('apple', m(95, 0.5, 25, 0.3, 19, 4.4)),
];

export const COMPOSITES: Composite[] = [
  { key: 'regular lunch', expands: '230g chicken thigh + 200g quinoa + tomato' },
  { key: 'usual breakfast', expands: '50g oats + 200ml milk + 1 banana' },
];
