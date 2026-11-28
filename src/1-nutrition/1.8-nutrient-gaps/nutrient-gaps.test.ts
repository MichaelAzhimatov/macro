// 1.8 nutrient-gaps — tests, with invented foods
import { describe, expect, it } from 'vitest';
import { emptyDay, MICRO_KEYS, type Day, type Food, type Meal, type Micros } from '../../0-core/0.1-data-model/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { makeTable } from '../1.2-food-table/index';
import { nutrientReport } from './index';

const mac = (cal: number) => ({ cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
const food = (key: string, per: 'g' | 'unit', cal: number, micros?: Micros): Food => ({ key, per, source: 'reference', macros: mac(cal), ...(micros ? { micros } : {}) });
const FOODS = [
  food('oats', 'g', 3.8, { iron: 0.04, magnesium: 1.2, sodium: 0.02 }),
  food('salmon', 'g', 2.1, { vitD: 0.11, omega3: 0.021, b12: 0.03 }),
  food('egg', 'unit', 72, { vitD: 1.1, b12: 0.5, iron: 0.9 }),
  food('rice', 'g', 1.3),                                 // no vitamins known
  food('kale', 'g', 0.5, { iron: 0.015, vitK: 4.8 }),
  food('ore', 'g', 1, { iron: 1 }),                       // absurdly rich, to cross a limit
];
const table = makeTable(FOODS, []);
const male30: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'maintain' };
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const meal = (name: string, cal: number): Meal => ({ at: null, name, cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 });
const day = (i: number, ...meals: Meal[]): Day => ({ ...emptyDay(iso(i)), meals });
const row = (days: Day[], key: string, p = male30, window = 14, today?: string) => nutrientReport(days, table, p, window, today).find((r) => r.nutrient === key)!;

describe('1.8 nutrientReport', () => {
  it('gives one row per tracked nutrient, in order', () => {
    expect(nutrientReport([day(0, meal('100g oats', 380))], table, male30).map((r) => r.nutrient)).toEqual([...MICRO_KEYS]);
  });

  it('averages per logged day, as a share of the reference, with the known share of energy', () => {
    const days = [day(0, meal('150g salmon', 315)), day(1, meal('100g salmon', 210), meal('2 eggs', 144))];
    const r = row(days, 'vitD');   // day 0: 16.5 µg; day 1: 11 + 2.2 = 13.2 µg
    expect(r.avg).toBeCloseTo(14.85);
    expect(r.reference).toBe(15);
    expect(r.pct).toBeCloseTo(0.99);
    expect(r.known).toBeCloseTo(1);
    expect(r.state).toBe('ok');
  });

  it('calls a clear shortfall low', () => {
    const r = row([day(0, meal('2 eggs', 144)), day(1, meal('2 eggs', 144))], 'vitD');
    expect(r.avg).toBeCloseTo(2.2);
    expect(r.pct).toBeCloseTo(2.2 / 15);
    expect(r.state).toBe('low');
  });

  it('never counts a food without the value as 0: the unknown share lowers "known", and under half is "unknown"', () => {
    const days = [day(0, meal('100g salmon', 210), meal('300g rice', 390))];   // 210 of 600 kcal have vitamin D data
    const r = row(days, 'vitD');
    expect(r.known).toBeCloseTo(0.35);
    expect(r.state).toBe('unknown');
    expect(r.avg).toBeCloseTo(11);   // what is known, honestly a lower bound
    expect(row([day(0, meal('100g salmon', 210), meal('100g rice', 130))], 'vitD').known).toBeCloseTo(210 / 340);
    expect(row([day(0, meal('100g salmon', 210), meal('100g rice', 130))], 'vitD').state).toBe('ok');   // 11/15 = 73 %, over the low line
  });

  it('counts calories the parser could not price as unknown, and never claims more than the meal\'s own calories', () => {
    expect(row([day(0, meal('100g salmon and a mystery stew', 800))], 'vitD').known).toBeCloseTo(210 / 800);
    expect(row([day(0, meal('1000g salmon', 100))], 'vitD').known).toBe(1);
  });

  it('uses only complete days: before today, inside the window, with a meal', () => {
    const days = [day(0, meal('2 eggs', 144)), day(9, meal('2 eggs', 144)), day(10, meal('1000g salmon', 2100)), emptyDay(iso(8)), day(1, meal('1000g salmon', 2100))];
    const r = row(days, 'vitD', male30, 5, iso(10));   // window = Jan 6..10 before today: only day 9 counts (day 8 empty, day 10 is today)
    expect(r.avg).toBeCloseTo(2.2);
    expect(row(days, 'vitD', male30, 14, iso(10)).avg).toBeGreaterThan(10);   // a wider window brings the early salmon day in
  });

  it('with no today given, the latest logged day counts', () => {
    expect(row([day(0, meal('2 eggs', 144))], 'vitD').avg).toBeCloseTo(2.2);
  });

  it('has nothing to say with no logged days', () => {
    const r = row([], 'vitD');
    expect(r).toMatchObject({ avg: null, known: 0, state: 'unknown', pct: null });
  });

  it('flags over a limit that applies to food, but not one that only applies to supplements', () => {
    expect(row([day(0, meal('100g ore', 100))], 'iron')).toMatchObject({ state: 'over-UL', ul: 45 });
    const mg = row([day(0, meal('300g oats', 1140))], 'magnesium');   // 360 mg: over the supplement-only 350 mg
    expect(mg.state).toBe('ok');
    expect(mg.ul).toBeUndefined();
  });

  it('never calls sodium low, only over its limit', () => {
    expect(row([day(0, meal('100g oats', 380))], 'sodium').state).toBe('ok');   // 2 mg, far under 1,500
  });

  it('has no reference under 19, and says so', () => {
    expect(row([day(0, meal('2 eggs', 144))], 'iron', { ...male30, ageYears: 17 })).toMatchObject({ reference: null, pct: null, state: 'unknown' });
  });

  it('uses the reference for the profile\'s sex and age', () => {
    const f = { ...male30, sex: 'female' as const, ageYears: 30 };
    expect(row([day(0, meal('2 eggs', 144))], 'iron', f).reference).toBe(18);
    expect(row([day(0, meal('2 eggs', 144))], 'iron', male30).reference).toBe(8);
  });

  it('suggests up to 3 of your own foods with the value: eaten first, then richest per calorie', () => {
    const r = row([day(0, meal('200g rice', 260), meal('2 eggs', 144))], 'iron');
    expect(r.foods).toEqual(['egg', 'ore', 'kale']);   // egg was eaten; then ore (1/kcal), kale (0.03/kcal), oats (0.01/kcal) — only 3
    expect(row([day(0, meal('200g rice', 260))], 'vitK').foods).toEqual(['kale']);
    expect(row([day(0, meal('200g rice', 260))], 'zinc').foods).toEqual([]);   // nothing in the table has it
  });

  it('survives malformed days and meals', () => {
    const bad = [{ ...emptyDay(iso(0)), meals: [null, { name: 5, cal: 'x' }] }, null, { date: 'nope' }] as never;
    expect(() => nutrientReport(bad, table, male30)).not.toThrow();
    expect(row(bad, 'iron').avg === null || typeof row(bad, 'iron').avg === 'number').toBe(true);
  });

  it('counts a repeated date once, the later entry winning', () => {
    const r = row([day(0, meal('1000g salmon', 2100)), day(0, meal('2 eggs', 144))], 'vitD');
    expect(r.avg).toBeCloseTo(2.2);
  });
});
