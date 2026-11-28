// 6.3 home-page — tests for homeSummary (the component is thin; no DOM test, no jsdom dependency)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { homeSummary, type HomeInput } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const OK = { cal: 2000, protein: 100, carb: 200, fat: 70, sugar: 40, fiber: 30 };
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const TODAY = iso(10);
const day = (i: number, o: Partial<Day> = {}, m: Partial<typeof OK & { q: number }> = {}): Day => ({
  ...emptyDay(iso(i)), meals: [{ at: null, name: 'x', q: 100, ...OK, ...m }], ...o,
});
const input = (o: Partial<HomeInput> = {}): HomeInput => ({
  days: [], targets: T, today: TODAY, review: [], health: [], actions: [], goal: 'maintain', ...o,
});

describe('6.3 homeSummary', () => {
  it('gives full targets and plain empty states when nothing is logged', () => {
    const s = homeSummary(input());
    expect(s).toMatchObject({ calLeft: 2000, proteinLeft: 100, goal: 'maintain', flags: [], actions: [] });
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

  it('counts review, health and plan, and lists only open action items', () => {
    const s = homeSummary(input({
      plan: { title: 'Upper/lower' },
      review: [{ title: 'a', status: 'open' }, { title: 'b', status: 'settled' }, { title: 'c', status: 'settled' }],
      health: [{ kind: 'injury', title: 'knee', status: 'active' }, { kind: 'illness', title: 'cold', status: 'closed' }],
      actions: [{ title: 'Weigh in', due: '2026-01-14', done: false }, { title: 'Book test', done: false }, { title: 'Old', done: true }],
    }));
    expect(s.cards).toMatchObject({ plan: 'Upper/lower', review: '1 open · 2 settled', health: '1 active' });
    expect(s.actions).toEqual(['Weigh in · 2026-01-14', 'Book test']);
  });
});
