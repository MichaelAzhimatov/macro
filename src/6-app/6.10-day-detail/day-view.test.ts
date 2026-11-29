// 6.10 day-detail — tests for dayView (the component is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { dayView } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const full = (): Day => ({
  ...emptyDay('2026-01-05'),
  weight: { lb: 167.4, at: '07:05' },
  sleep: { bed: '23:00', wake: '07:00', hours: 8 },
  meals: [{ at: '22:06', name: 'oats', cal: 466, protein: 27, carb: 58, fat: 15, sugar: 3, fiber: 6, q: 100 }],
  session: { name: 'Training A', start: null, end: null, minutes: 50 },
  training: [{ at: null, exercise: 'Squat', sets: [[145, 10], [145, 10]] }, { at: null, exercise: 'Pull-up', sets: [[0, 8], [0, 6]] }],
  body: { waist: 32, chest: 40 },
  notes: 'felt strong',
});

describe('6.10 dayView', () => {
  it('shows everything that was recorded', () => {
    const v = dayView(full(), T);
    expect(v.weight).toBe('167.4 lb · 07:05');
    expect(v.meals).toEqual([{ text: 'oats', meta: '22:06 · 466 cal · 27p 58c 15f' }]);
    expect(v.totals.map((r) => r.name)).toEqual(['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber']);
    expect(v.session).toBe('Training A · 50 min');
    expect(v.training).toEqual([{ text: 'Squat', meta: '145×10, 145×10' }, { text: 'Pull-up', meta: '8, 6' }]);
    expect(v.body).toEqual([{ text: 'waist', meta: '32' }, { text: 'chest', meta: '40' }]);
    expect(v.sleep).toBe('23:00 → 07:00 · 8 h');
    expect(v.notes).toBe('felt strong');
  });

  it('tags warm-up, drop and failure sets and shows RPE', () => {
    const d = { ...full(), training: [{ at: null, exercise: 'Squat', sets: [[45, 10, 'a', { t: 'w' }], [225, 5, 'b', { rpe: 8.5 }], [185, 6, 'c', { t: 'd', rpe: 9 }], [225, 3, 'd', { t: 'f' }]] }] } as Day;
    expect(dayView(d, T).training[0]!.meta).toBe('45×10 (warm-up), 225×5 @8.5, 185×6 (drop) @9, 225×3 (failure)');
  });

  it('leaves out what is missing', () => {
    const v = dayView(emptyDay('2026-01-05'), T);
    expect(v).toMatchObject({ weight: null, meals: [], totals: [], session: null, training: [], body: [], sleep: null, notes: null });
  });

  it('survives malformed days', () => {
    const bad = { ...emptyDay('2026-01-05'), meals: [null] as never, training: [null, { exercise: 'x', sets: [null, [5, 5]] }] as never, body: { a: NaN } as never };
    expect(() => dayView(bad, T)).not.toThrow();
    expect(dayView(bad, T).training).toEqual([{ text: 'x', meta: '5×5' }]);
  });
});
