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

const DAY = 86_400_000;
const dayNo = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY);

/** Complete = before today and at least one meal; an empty day is missing data, not 0 kcal. */
const complete = (d: Day, today: string) =>
  d.date < today && Array.isArray(d.meals) && d.meals.some((m) => !!m && typeof m === 'object');

/** Days a rule averages: 1-day = yesterday only (none if not logged); N-day = complete days within the last N calendar days before today. */
function pick(days: Day[], window: number, today: string): Day[] {
  const byDate = new Map<string, Day>();   // duplicate dates: the later entry wins
  for (const d of days) if (d?.date) byDate.set(d.date, d);
  const done = [...byDate.values()].filter((d) => complete(d, today)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (window === 1) return done.filter((d) => dayNo(d.date) === dayNo(today) - 1);
  return done.filter((d) => dayNo(d.date) >= dayNo(today) - window);
}

/** Flags for the complete days before `today`. Today's partial day never raises a flag. Returns every breach, [] if none. */
export function guardrails(days: Day[], targets: Targets, today: string): Flag[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || new Date(today + 'T00:00:00Z').toISOString().slice(0, 10) !== today)
    throw new Error(`guardrails: invalid today "${today}", expected a real YYYY-MM-DD date`);
  const flags: Flag[] = [];
  for (const r of RULES) {
    const used = pick(days, r.window, today);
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
