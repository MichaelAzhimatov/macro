// 1.4 guardrails — flags nutrients that are genuinely off, over windows matched to biology
import type { Day, Macros, Targets } from '../../0-core/0.1-data-model/index';
import { dayTotals } from '../1.3-day-totals/index';
import { RULES, type Rule } from './rules';

export interface Flag {
  nutrient: keyof Macros;
  window: number;
  direction: 'low' | 'high';
  value: number;   // the average
  limit: number;
  days: number;    // days actually averaged (fewer than window when history is short)
}

/** Days for a rule: 1-day uses today; longer windows use the last N complete days (today excluded). */
function pick(days: Day[], window: number): Day[] {
  return window === 1 ? days.slice(-1) : days.slice(0, -1).slice(-window);
}

/** `days` run oldest→newest; the last is today. Returns every breach, [] if none. */
export function guardrails(days: Day[], targets: Targets): Flag[] {
  const flags: Flag[] = [];
  for (const r of RULES) {
    const used = pick(days, r.window);
    if (!used.length) continue;
    const value = used.reduce((s, d) => s + dayTotals(d)[r.nutrient], 0) / used.length;
    const limit = r.share * targets[r.target];
    if (r.direction === 'low' ? value < limit : value > limit) flags.push(flag(r, value, limit, used.length));
  }
  return flags;
}

const round = (n: number) => Math.round(n * 10) / 10;
const flag = (r: Rule, value: number, limit: number, days: number): Flag =>
  ({ nutrient: r.nutrient, window: r.window, direction: r.direction, value: round(value), limit: round(limit), days });
