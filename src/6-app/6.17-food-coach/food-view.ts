// 6.17 food-coach — what the food plan and the weekly check-in show, as plain text
import type { Targets } from '../../0-core/0.1-data-model/index';
import type { DayPlan, PlanItem } from '../../5-coach/5.5-day-plan/index';
import type { Adjustment, Estimate } from '../../5-coach/5.7-adaptive-targets/index';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
/** The text the log box would price back to the same food: "150g chicken breast", "2 egg". */
const itemText = (i: PlanItem) => (i.per === 'g' ? `${i.qty}g ${i.key}` : `${i.qty} ${i.key}`);
const TOTALS: [keyof Targets, keyof DayPlan['totals'], string, string][] = [
  ['cal', 'cal', 'Calories', 'kcal'], ['protein', 'protein', 'Protein', 'g'], ['carb', 'carb', 'Carbs', 'g'],
  ['fat', 'fat', 'Fat', 'g'], ['sugarMax', 'sugar', 'Sugar', 'g at most'], ['fiberMin', 'fiber', 'Fiber', 'g at least'],
];

const FULL_DAY = "Planned for a full day — meals already logged today aren't subtracted yet.";

/** `logged`: log texts already logged this session, so a meal is never logged twice by a double tap. */
export function planView(p: DayPlan, t: Targets, logged: ReadonlySet<string> = new Set()) {
  return {
    message: p.message,
    fullDay: p.meals.length ? FULL_DAY : undefined,
    meals: p.meals.map((m, n) => ({
      title: `Meal ${n + 1}`, cal: m.macros.cal,
      meta: `${fmt(m.macros.cal)} kcal · ${fmt(m.macros.protein)} g protein`,
      lines: m.items.map((i) => ({ text: i.key, meta: i.per === 'g' ? `${i.qty} g` : `${i.qty}` })),
      logText: m.items.map(itemText).join(' + '),
      logged: logged.has(m.items.map(itemText).join(' + ')),
    })),
    totals: p.meals.length ? TOTALS.map(([tk, mk, label, unit]) => ({ text: label, meta: `${fmt(p.totals[mk])} of ${fmt(t[tk])} ${unit}` })) : [],
    misses: p.misses,
    skipped: p.skipped.map((s) => `Couldn't use '${s.key}' — ${s.reason}.`),
    notes: p.nutrientNotes,
    allergyNote: p.allergyNote,
  };
}

const DAY = 86_400_000;
const plusDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const ROWS: [keyof Targets, string][] = [['cal', 'Calories'], ['protein', 'Protein'], ['carb', 'Carbs'], ['fat', 'Fat']];

/** Due once a week. Never applied here: `canApply` only says there is a real change to offer. `adj` null = no saved profile. */
export function checkInView(e: Estimate, adj: Adjustment | null, t: Targets, lastCheckIn: string | undefined, today: string) {
  const due = !lastCheckIn || plusDays(lastCheckIn, 7) <= today;
  if (!due) return { due, lines: [`Next check-in on ${plusDays(lastCheckIn!, 7)}.`], rows: [], canApply: false, next: null };
  if (!adj) return { due, lines: ['Set up your profile first (Targets) to get a weekly check-in.'], rows: [], canApply: false, next: null };
  if (e.kcal === null) return { due, lines: e.lines, rows: [], canApply: false, next: null };
  const next = adj.targets;
  const changed = !!next && ROWS.some(([k]) => next[k] !== t[k]);
  return {
    due,
    lines: [...e.lines, `Confidence: ${e.confidence}.`, adj.reason, ...(adj.error ? [adj.error] : [])],
    rows: changed ? ROWS.map(([k, label]) => ({ text: label, meta: `${fmt(t[k])} → ${fmt(next![k])}` })) : [],
    canApply: changed, next: changed ? next : null,
  };
}
