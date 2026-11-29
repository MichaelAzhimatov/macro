// 6.17 food-coach — tests: what the food plan and the weekly check-in show
import { describe, expect, it } from 'vitest';
import { makeTable } from '../../1-nutrition/1.2-food-table/index';
import { dayPlan, type DayPlan } from '../../5-coach/5.5-day-plan/index';
import { BALANCED, TARGETS } from '../../5-coach/5.5-day-plan/fixtures';
import { estimateExpenditure, weeklyAdjustment } from '../../5-coach/5.7-adaptive-targets/index';
import { log } from '../../5-coach/5.7-adaptive-targets/fixtures';
import { prepareMeal } from '../6.2-log-box/index';
import { checkInView, planView } from './food-view';

const table = makeTable(BALANCED, []);
const today = '2026-03-01';
const who = { weightKg: 82, heightCm: 180, ageYears: 35, sex: 'male' as const, activity: 'moderate' as const, goal: 'lose' as const, rate: 0.25 };

describe('planView', () => {
  const v = planView(dayPlan(TARGETS, table, { allergies: ['nuts'] }), TARGETS);
  it('shows each meal with its items and a text that logs back to the same food', () => {
    expect(v.meals).toHaveLength(4);
    const m = v.meals[0]!;
    expect(m.title).toBe('Meal 1');
    expect(m.lines.every((l) => /^\d+(\.\d+)?( g)?$/.test(l.meta))).toBe(true);
    const p = prepareMeal(m.logText, table, new Date(2026, 2, 1, 8, 0));
    expect('meal' in p && Math.abs(p.meal.cal - m.cal)).toBeLessThanOrEqual(2);
  });
  it('shows day totals against targets, and the allergy label note', () => {
    expect(v.totals.map((r) => r.text)).toEqual(['Calories', 'Protein', 'Carbs', 'Fat', 'Sugar', 'Fiber']);
    expect(v.totals[0]!.meta).toMatch(/^[\d,]+ of 2,000 kcal$/);
    expect(v.allergyNote).toMatch(/food names only/);
  });
  it('marks a meal logged once it has been logged this session, and says the plan is for a full day', () => {
    const first = v.meals[0]!;
    expect(first.logged).toBe(false);
    const w = planView(dayPlan(TARGETS, table, { allergies: ['nuts'] }), TARGETS, new Set([first.logText]));
    expect(w.meals.map((m) => m.logged)).toEqual([true, false, false, false]);
    expect(v.fullDay).toBe("Planned for a full day — meals already logged today aren't subtracted yet.");
  });
  it('passes the message on as is, and says which foods it could not use', () => {
    const none: DayPlan = { meals: [], totals: { cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, misses: [], nutrientNotes: [], skipped: [{ key: 'beef lasagne', reason: 'a whole dish, not an ingredient' }], message: 'Add a carb food.' };
    const w = planView(none, TARGETS);
    expect(w.message).toBe('Add a carb food.');
    expect(w.meals).toEqual([]);
    expect(w.fullDay).toBeUndefined();
    expect(w.skipped).toEqual(["Couldn't use 'beef lasagne' — a whole dish, not an ingredient."]);
  });
});

describe('checkInView', () => {
  const targets = { cal: 2500, protein: 160, carb: 270, fat: 75, sugarMax: 60, fiberMin: 35 };
  const days = log(today, 29, () => 2750, (i) => (i % 2 ? null : 180));
  const e = estimateExpenditure(days, today);
  it('is due without a check-in this week, and shows current → new', () => {
    const v = checkInView(e, weeklyAdjustment(e, targets, who), targets, undefined, today);
    expect(v.due).toBe(true);
    expect(v.canApply).toBe(true);
    expect(v.rows[0]).toEqual({ text: 'Calories', meta: '2,500 → 2,480' });
    expect(v.lines.join(' ')).toMatch(/Estimated energy use: ~2,750/);
    expect(v.lines).toContain('Confidence: good.');
  });
  it('waits a week after the last check-in', () => {
    const v = checkInView(e, weeklyAdjustment(e, targets, who), targets, '2026-02-26', today);
    expect(v.due).toBe(false);
    expect(v.canApply).toBe(false);
    expect(v.lines).toEqual(['Next check-in on 2026-03-05.']);
    expect(checkInView(e, weeklyAdjustment(e, targets, who), targets, '2026-02-22', today).due).toBe(true);
  });
  it('offers nothing to apply when there is not enough data or the target holds', () => {
    const few = estimateExpenditure(log(today, 5, () => 2500, () => 180), today);
    const v = checkInView(few, weeklyAdjustment(few, targets, who), targets, undefined, today);
    expect(v.canApply).toBe(false);
    expect(v.lines).toEqual(['Not enough data yet: 4 days, 5 weigh-ins.']);
    const hold = checkInView({ ...e, noisy: true }, weeklyAdjustment({ ...e, noisy: true }, targets, who), targets, undefined, today);
    expect(hold.canApply).toBe(false);
    expect(hold.lines).toContain('Weight moved a lot — holding your target this week.');
  });
  it('asks for a profile first', () => {
    expect(checkInView(e, null, targets, undefined, today).lines).toEqual(['Set up your profile first (Targets) to get a weekly check-in.']);
  });
});
