// 6.3 home-page — tests for homeSummary (the component is thin; no DOM test, no jsdom dependency)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { homeSummary, type HomeInput } from './index';
import type { ActionItem, HealthEntry, ReviewItem } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const OK = { cal: 2000, protein: 100, carb: 200, fat: 70, sugar: 40, fiber: 30 };
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const TODAY = iso(10);
const day = (i: number, o: Partial<Day> = {}, m: Partial<typeof OK & { q: number }> = {}): Day => ({
  ...emptyDay(iso(i)), meals: [{ at: null, name: 'x', q: 100, ...OK, ...m }], ...o,
});
const rev = (status: ReviewItem['status']): ReviewItem => ({ id: 'r', title: 'a', status, summary: '', date: '2026-01-01' });
const hl = (status: HealthEntry['status'], o: Partial<HealthEntry> = {}): HealthEntry =>
  ({ id: 'h', kind: 'injury', title: 'knee', status, start: '2026-01-01', notes: '', ...o });
const act = (title: string, o: Partial<ActionItem> = {}): ActionItem => ({ id: title, title, done: false, ...o });
const input = (o: Partial<HomeInput> = {}): HomeInput => ({
  days: [], targets: T, today: TODAY, review: [], health: [], actions: [], goal: 'maintain', ...o,
});

describe('6.3 homeSummary', () => {
  it('gives full targets and plain empty states when nothing is logged', () => {
    const s = homeSummary(input());
    expect(s).toMatchObject({ calLeft: 2000, proteinLeft: 100, goal: 'maintain', flags: [], nextAction: null });
    expect(s.weightLine).toBe('No weigh-ins yet');
    expect(s.cards).toEqual({
      today: 'Nothing logged today', workout: 'No workouts logged yet', plan: 'No plan yet',
      review: 'No review yet', health: 'Nothing active', progress: 'No weigh-ins yet',
    });
  });

  it("shows what's left today and the Today card", () => {
    const today = day(10, {}, { cal: 600, protein: 40, q: 80 });
    const s = homeSummary(input({ days: [today] }));
    expect(s).toMatchObject({ calLeft: 1400, proteinLeft: 60 });
    expect(s.cards.today).toBe('1 meal · 80% itemised');
  });

  it('lets what is left go negative when over target', () => {
    expect(homeSummary(input({ days: [day(10, {}, { cal: 2300 })] })).calLeft).toBe(-300);
  });

  it('describes the weight trend with its mean, window and reading count', () => {
    const days = Array.from({ length: 12 }, (_, i) => day(i - 1, { weight: { lb: 167.4, at: null } }));
    const s = homeSummary(input({ days }));
    expect(s.weightLine).toBe('167.4 lb · 14-day mean · 12 readings');
    expect(s.cards.progress).toBe(s.weightLine);
    expect(homeSummary(input({ days: [day(9, { weight: { lb: 170, at: null } })] })).weightLine).toBe('170 lb · 14-day mean · 1 reading');
  });

  it('turns guardrail flags into text, only when something is off', () => {
    const days = Array.from({ length: 9 }, (_, i) => day(i + 1, {}, i === 8 ? { protein: 50 } : {}));
    expect(homeSummary(input({ days })).flags).toEqual(['protein low · 50 vs 90 · 1-day, 1 day']);
  });

  it('summarises the workout card from days', () => {
    const session = { name: 'Training A', start: null, end: null, minutes: null };
    const days = [day(2, { session }), day(8, { session }), day(9, { session: { ...session, name: 'Recovery B' } })];
    expect(homeSummary(input({ days })).cards.workout).toBe('Last: Recovery B · 2026-01-10 · 2 this week');
  });

  it('counts review, health and plan; health ignores closed, ended and future entries', () => {
    const s = homeSummary(input({
      plan: { title: 'Upper/lower' },
      review: [rev('open'), rev('settled'), rev('settled')],
      health: [hl('active'), hl('closed'), hl('active', { end: '2026-01-05' }), hl('active', { start: '2026-02-01' })],
    }));
    expect(s.cards).toMatchObject({ plan: 'Upper/lower', review: '1 open · 2 settled', health: '1 active' });
  });

  it('shows the next open action with its date: dated first by due date, undated last, done never', () => {
    const actions = [act('Book test'), act('Later', { due: '2026-01-20' }), act('Weigh in', { due: '2026-01-14' }), act('Old', { done: true, due: '2026-01-01' })];
    expect(homeSummary(input({ actions })).nextAction).toBe('Weigh in · 2026-01-14 (+2 more)');
    expect(homeSummary(input({ actions: [act('Book test')] })).nextAction).toBe('Book test');
  });

  it('skips null meals when counting', () => {
    const d = { ...day(10), meals: [null, ...day(10).meals, undefined] as never };
    expect(homeSummary(input({ days: [d] })).cards.today).toBe('1 meal · 100% itemised');
  });

  it('gives the macro picture: meters, calorie split and pace line from today\'s meals and the saved targets', () => {
    const none = homeSummary(input());
    expect(none.split).toBeNull();
    expect(none.pace).toBeNull();
    expect(none.meters.map((m) => m.state)).toEqual(['good', 'good', 'good', 'good', 'good', 'good']);
    const s = homeSummary(input({ days: [day(10, {}, { cal: 700, protein: 5, carb: 40, fat: 24, sugar: 5, fiber: 10 })] }));
    expect(s.meters[0]).toMatchObject({ label: 'Calories', text: '700 / 2,000' });
    expect(s.split).toEqual({ protein: 5, carb: 40, fat: 55 });
    expect(s.pace).toBe('Protein running behind — 5 % of target at 35 % of calories');
    expect(homeSummary(input({ days: [day(10, {}, { cal: 700, fat: 49, protein: 35, sugar: 5, fiber: 10 })] })).pace).toBe('Fat running hot — 70 % of target at 35 % of calories');
  });
});
