// 6.3 home-page — turns the day log and coach items into the plain strings Home shows
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { calorieSplit, dayTotals, itemisedShare, macroMeters, paceLine, remaining } from '../../1-nutrition/1.3-day-totals/index';
import { guardrails, type Flag } from '../../1-nutrition/1.4-guardrails/index';
import { weightTrend } from '../../3-progress/3.1-weight-trend/index';
import { counts, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { activeHealth, type HealthEntry } from '../../3-progress/3.5-health/index';
import { openActions, type ActionItem } from '../../3-progress/3.6-action-items/index';

export type { ReviewItem, HealthEntry, ActionItem };

export interface HomeInput {
  days: Day[]; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[];
  goal: string; plan?: { title: string };
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const flagText = (f: Flag) =>
  `${f.nutrient} ${f.direction} · ${f.value} vs ${f.limit} · ${f.window}-day, ${plural(f.days, 'day')}`;
const daysBefore = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);

function workoutLine(days: Day[], today: string): string {
  const done = days.filter((d) => d.session && d.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = done[done.length - 1];
  if (!last?.session) return 'No workouts logged yet';
  const week = done.filter((d) => d.date > daysBefore(today, 7)).length;
  return `Last: ${last.session.name} · ${last.date} · ${week} this week`;
}

export function homeSummary(i: HomeInput) {
  const day = [...i.days].reverse().find((d) => d.date === i.today) ?? emptyDay(i.today);
  const eaten = dayTotals(day);
  const left = remaining(eaten, i.targets);
  const w = weightTrend(i.days, 14, i.today);
  const weightLine = w.mean === null ? 'No weigh-ins yet' : `${w.mean} lb · 14-day mean · ${plural(w.count, 'reading')}`;
  const { open, settled } = counts(i.review);
  const active = activeHealth(i.health, i.today).length;
  const meals = day.meals.filter((m) => m && typeof m === 'object').length;
  const todo = openActions(i.actions);
  return {
    calLeft: left.cal, proteinLeft: left.protein,
    meters: macroMeters(eaten, i.targets), split: calorieSplit(eaten), pace: paceLine(eaten, i.targets), weightLine, goal: i.goal,
    flags: guardrails(i.days, i.targets, i.today).map(flagText),
    nextAction: todo[0] ? `${todo[0].title}${todo[0].due ? ` · ${todo[0].due}` : ''}${todo.length > 1 ? ` (+${todo.length - 1} more)` : ''}` : null,
    cards: {
      today: meals ? `${plural(meals, 'meal')} · ${itemisedShare(day)}% itemised` : 'Nothing logged today',
      workout: workoutLine(i.days, i.today),
      plan: i.plan?.title ?? 'No plan yet',
      review: i.review.length ? `${open} open · ${settled} settled` : 'No review yet',
      health: active ? `${active} active` : 'Nothing active',
      progress: weightLine,
    },
  };
}

export type HomeSummary = ReturnType<typeof homeSummary>;
