// 6.10 day-detail — tests for dayView (the component is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { dayView } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 60, fiberMin: 30 };
const full = (): Day => ({
  ...emptyDay('2026-01-05'),
  weight: { lb: 167.4, at: '08:15' },
  sleep: { bed: '23:00', wake: '07:00', hours: 8 },
  meals: [
    { at: '08:00', name: 'oats', cal: 466, protein: 27, carb: 58, fat: 15, sugar: 3, fiber: 6, q: 100 },
    { at: '13:00', name: 'rice and beans', cal: 700, protein: 30, carb: 110, fat: 10, sugar: 2, fiber: 12, q: 50 },
  ],
  session: { name: 'Training A', start: '21:00', end: '22:15', minutes: 75 },
  training: [
    { at: '21:00', exercise: 'Squat', sets: [[135, 5, 'a', { t: 'w' }], [225, 5, 'b', { rpe: 8.5 }], [225, 5, 'c']] },
    { at: '21:40', exercise: 'Pull-up', sets: [[0, 8], [0, 6]] },
  ],
  body: { waist: 32, chest: 40 }, bodyAt: '07:30',
  notes: 'felt strong',
});
const sec = (d: Day, title: string) => dayView(d, T).sections.find((s) => s.title === title)!;

describe('6.10 dayView', () => {
  it('readout: calories and protein against targets, volume, minutes', () => {
    const r = dayView(full(), T).readout;
    expect(r.map((x) => x.value)).toEqual(['−834', '−43 g', '2,250 lb', '75 min']);
    expect(r[0]!.over).toBe(false);
  });

  it('macros: split, table rows with targets and tones, itemised note', () => {
    const m = dayView(full(), T).macros!;
    expect(m.note).toBe('72 % itemised · rest estimated');
    expect(m.split).toEqual({ protein: 14, carb: 53, fat: 33 });   // 57 g, 168 g, 25 g
    expect(m.rows.map((r) => r.cells[0])).toEqual(['Protein', 'Carbs', 'Fat', 'Sugar', 'Fiber']);
    expect(m.rows[0]!.cells).toEqual(['Protein', '57 g', '20 %', '100 g']);
    expect(m.rows[3]!.cells[3]).toBe('max 60');
    expect(m.rows[4]!.cells).toEqual(['Fiber', '18 g', '—', 'min 30']);
    expect(m.pace).toBeNull();
  });

  it('pace line only when the day is today and in progress', () => {
    const d = { ...full(), meals: [full().meals[1]!] };
    expect(dayView(d, T, '2026-01-04').macros!.pace).toBeNull();
    expect(dayView(d, { ...T, protein: 300 }, '2026-01-05').macros!.pace).toContain('Protein');
  });

  it('weight and sleep sections', () => {
    expect(sec(full(), 'Weight')).toMatchObject({ note: 'at 08:15', rows: [['Weight', '167.4 lb']] });
    expect(sec(emptyDay('2026-01-05'), 'Weight')).toMatchObject({ note: 'not weighed', rows: [] });
    expect(sec(full(), 'Sleep')).toMatchObject({ note: '8 h', rows: [['To bed', '23:00'], ['Woke', '07:00'], ['Hours', '8']] });
    expect(dayView(emptyDay('2026-01-05'), T).sections.map((s) => s.title)).not.toContain('Sleep');
  });

  it('meals table with a total row', () => {
    const s = sec(full(), 'Meals');
    expect(s.note).toBe('2 logged');
    expect(s.rows[0]).toEqual(['08:00', 'oats', '466', '27', '58', '15', '3', '6']);
    expect(s.foot).toEqual(['', 'Total', '1,166', '57', '168', '25', '5', '18']);
  });

  it('training table: set tags, RPE, and volume from working sets only', () => {
    const s = sec(full(), 'Training');
    expect(s.note).toBe('Training A · 21:00–22:15');
    expect(s.rows[0]).toEqual(['21:00', 'Squat', '135×5 (warm-up), 225×5 @8.5, 225×5', '2,250']);
    expect(s.rows[1]![2]).toBe('8, 6');
    expect(s.foot).toEqual(['', 'Total volume', '', '2,250']);
  });

  it('measurements and notes', () => {
    expect(sec(full(), 'Measurements')).toMatchObject({ note: 'taken at 07:30', rows: [['waist', '32'], ['chest', '40']] });
    expect(sec(emptyDay('2026-01-05'), 'Measurements').note).toBe('not taken');
    expect(dayView(full(), T).notes).toBe('felt strong');
  });

  it('an empty day is flagged empty and shows rest day', () => {
    const v = dayView(emptyDay('2026-01-05'), T);
    expect(v).toMatchObject({ empty: true, macros: null, notes: null });
    expect(sec(emptyDay('2026-01-05'), 'Training').note).toBe('rest day');
  });

  it('survives malformed days', () => {
    const bad = { ...emptyDay('2026-01-05'), meals: [null] as never, training: [null, { exercise: 'x', sets: [null, [5, 5]] }] as never, body: { a: NaN } as never };
    expect(() => dayView(bad, T)).not.toThrow();
    expect(sec(bad, 'Training').rows).toEqual([['—', 'x', '5×5', '25']]);
    expect(sec(bad, 'Measurements').rows).toEqual([]);
  });
});
