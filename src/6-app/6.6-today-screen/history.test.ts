// 6.6 today-screen — tests for the history list (the component is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { historyRows } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 60, fiberMin: 30 };
const day = (date: string, o: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...o });
const meal = { at: null, name: 'x', cal: 2100, protein: 140, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 };

describe('6.6 historyRows', () => {
  it('lists earlier days newest first, never today or later', () => {
    const rows = historyRows([day('2026-01-03'), day('2026-01-06'), day('2026-01-05'), day('2026-01-04')], '2026-01-05');
    expect(rows.map((r) => r.date)).toEqual(['2026-01-04', '2026-01-03']);
  });

  it('summarises weight, sleep, calories, protein and session, with dashes and Rest for gaps', () => {
    const full = day('2026-01-04', { weight: { lb: 167.4, at: null }, sleep: { bed: null, wake: null, hours: 7.5 }, meals: [meal], session: { name: 'Training A', start: null, end: null, minutes: null } });
    const rows = historyRows([full, day('2026-01-03')], '2026-01-05');
    expect(rows[0]!.meta).toBe('167.4 lb · 7.5 h · 2,100 cal · 140 g · Training A');
    expect(rows[1]!.meta).toBe('— lb · — h · — cal · — g · Rest');
  });

  it('gives a calorie bar with the signed difference when targets are known', () => {
    const rows = historyRows([day('2026-01-04', { meals: [meal] }), day('2026-01-03')], '2026-01-05', T);
    expect(rows[0]!.bar).toMatchObject({ text: '+100', state: 'good' });
    expect(rows[0]!.bar!.ratio).toBeCloseTo(1.05);
    expect(rows[1]!.bar).toBeNull();
    expect(historyRows([day('2026-01-04', { meals: [meal] })], '2026-01-05')[0]!.bar).toBeNull();
  });

  it('counts a duplicated date once (later wins) and skips bad entries', () => {
    const rows = historyRows([day('2026-01-04', { weight: { lb: 1 as never, at: null } }), day('2026-01-04', { weight: { lb: 170, at: null } }), null, day('nope')] as never, '2026-01-05');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.meta.startsWith('170 lb')).toBe(true);
  });
});
