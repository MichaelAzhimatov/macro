// 1.4 guardrails — the one table of rules; limits are a share of a target, never a number
import type { Macros, Targets } from '../../0-core/0.1-data-model/index';

export interface Rule {
  nutrient: keyof Macros;
  window: number;                 // days averaged
  direction: 'low' | 'high';
  share: number;                  // limit = share × targets[target]
  target: keyof Targets;
}

export const RULES: Rule[] = [
  { nutrient: 'protein', window: 1, direction: 'low', share: 0.9, target: 'protein' },
  { nutrient: 'carb', window: 3, direction: 'low', share: 0.85, target: 'carb' },
  { nutrient: 'fiber', window: 3, direction: 'low', share: 0.8, target: 'fiberMin' },
  { nutrient: 'fat', window: 7, direction: 'high', share: 1.15, target: 'fat' },
  { nutrient: 'cal', window: 7, direction: 'low', share: 0.95, target: 'cal' },
  { nutrient: 'cal', window: 7, direction: 'high', share: 1.07, target: 'cal' },
  { nutrient: 'sugar', window: 7, direction: 'high', share: 1, target: 'sugarMax' },
];
