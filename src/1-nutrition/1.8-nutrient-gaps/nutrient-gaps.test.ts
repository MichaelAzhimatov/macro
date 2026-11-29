// 1.8 nutrient-gaps — tests, with invented foods
import { describe, expect, it } from 'vitest';
import { emptyDay, MICRO_KEYS, type Day, type Food, type Meal, type Micros } from '../../0-core/0.1-data-model/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { makeTable } from '../1.2-food-table/index';
import { nutrientReport } from './index';

const mac = (cal: number) => ({ cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
const food = (key: string, per: 'g' | 'unit', cal: number, micros?: Micros, ref?: Food['ref']): Food =>
  ({ key, per, source: 'reference', macros: mac(cal), ...(micros ? { micros } : {}), ...(ref ? { ref } : {}) });
const FOODS = [
  food('oats', 'g', 3.8, { iron: 0.04, magnesium: 1.2, sodium: 0.02 }),
  food('salmon', 'g', 2.1, { vitD: 0.11, omega3: 0.021, b12: 0.03 }),
  food('egg', 'unit', 72, { vitD: 1.1, b12: 0.5, iron: 0.9 }),
  food('rice', 'g', 1.3),                                 // nothing known
  food('kale', 'g', 0.5, { iron: 0.015, vitK: 4.8 }),
  food('ore', 'g', 1, { iron: 1 }),                       // absurdly rich, to cross a limit
  food('brine', 'g', 1, { sodium: 3 }),
  food('yogurt', 'g', 0.6, undefined, { fdcId: 170903, name: 'Yogurt, Greek, plain', micros: { calcium: 1.1, zinc: 0.009, b12: 0.004 } }),   // branded: no values of its own
  food('egg white', 'unit', 17, undefined, { fdcId: 2, name: 'Egg white, raw', micros: { b12: 0.016 } }),   // per item, look-alike per gram, no grams known
  { ...food('big egg', 'unit', 90, undefined, { fdcId: 3, name: 'Egg, whole, raw', micros: { b12: 0.016 } }), unit_g: 50 },   // 50 g per item
  food('cheese', 'g', 4, { iron: 0.001 }, { fdcId: 1, name: 'Cheese', micros: { iron: 0.5, calcium: 7 } }),   // its own iron wins over the look-alike's
];
const table = makeTable(FOODS, []);
const male30: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'maintain' };
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const meal = (name: string, cal: number): Meal => ({ at: null, name, cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 });
const day = (i: number, ...meals: Meal[]): Day => ({ ...emptyDay(iso(i)), meals });
const TODAY = iso(30);
/** One logged day in the window, then the row for `key`. */
const one = (key: string, ...meals: Meal[]) => row([day(20, ...meals)], key);
const row = (days: Day[], key: string, p = male30, today = TODAY, window = 14) => nutrientReport(days, table, p, today, window).find((r) => r.nutrient === key)!;

describe('1.8 shape and window', () => {
  it('gives one row per tracked nutrient, in order', () => {
    expect(nutrientReport([day(20, meal('100g oats', 380))], table, male30, TODAY).map((r) => r.nutrient)).toEqual([...MICRO_KEYS]);
  });
  it('needs a real today', () => {
    expect(() => nutrientReport([], table, male30, '2026-02-30')).toThrow(/invalid today/);
    expect(() => nutrientReport([], table, male30, '' as string)).toThrow(/invalid today/);
  });
  it('uses only complete days before today, inside the window, with a meal, each date once', () => {
    const days = [day(0, meal('1000g salmon', 2100)), day(24, meal('2 eggs', 144)), emptyDay(iso(25)), day(29, meal('2 eggs', 144)), day(30, meal('1000g salmon', 2100)), day(29, meal('2 eggs', 144))];
    const r = row(days, 'vitD', male30, TODAY, 7);   // window = Jan 24..30: day 0 is too old, day 30 is today, day 25 is empty
    expect(r.likely).toBeCloseTo(2.2);   // two eggs a day, over the two logged days (the repeated date counts once)
    expect(row(days, 'vitD', male30, TODAY, 40).likely).toBeGreaterThan(10);   // a wider window brings the early salmon day in
  });
  it('has nothing to say with no logged days', () => {
    expect(row([], 'vitD')).toMatchObject({ floor: null, likely: null, verdict: 'cant-tell', coverage: { measured: 0, estimated: 0, unknown: 1 } });
  });
  it('survives malformed days and meals', () => {
    const bad = [{ ...emptyDay(iso(20)), meals: [null, { name: 5, cal: 'x' }] }, null, { date: 'nope' }] as never;
    expect(() => nutrientReport(bad, table, male30, TODAY)).not.toThrow();
  });
});

describe('1.8 measured, estimated, unknown', () => {
  it('adds measured values to the floor and the likely amount, and estimates only to the likely amount', () => {
    const r = one('b12', meal('100g salmon', 210), meal('200g yogurt', 120));   // 3 µg measured; 0.8 µg from the yogurt's look-alike
    expect(r.floor).toBeCloseTo(3);
    expect(r.likely).toBeCloseTo(3.8);
    expect(r.coverage.measured).toBeCloseTo(210 / 330);
    expect(r.coverage.estimated).toBeCloseTo(120 / 330);
    expect(r.coverage.unknown).toBeCloseTo(0);
  });
  it('never calls an estimate measured, and a food\'s own value beats its look-alike\'s', () => {
    const r = one('iron', meal('100g cheese', 400));
    expect(r.floor).toBeCloseTo(0.1);   // its own 0.001 mg/g, not the look-alike's 0.5
    expect(r.likely).toBeCloseTo(0.1);
    expect(r.coverage).toEqual({ measured: 1, estimated: 0, unknown: 0 });
    const c = one('calcium', meal('100g cheese', 400));   // no own calcium: the look-alike fills it, as an estimate
    expect(c.floor).toBe(0);
    expect(c.likely).toBeCloseTo(700);
    expect(c.coverage).toEqual({ measured: 0, estimated: 1, unknown: 0 });
  });
  it('counts a food with no value and no look-alike as unknown, never 0 measured, and lists it to confirm (most energy first)', () => {
    const r = one('vitD', meal('100g salmon and 200g rice and 100g yogurt', 530));   // 210 + 260 + 60 kcal priced
    expect(r.coverage.measured).toBeCloseTo(210 / 530);
    expect(r.coverage.unknown).toBeCloseTo(320 / 530);
    expect(r.confirm).toEqual([{ name: 'rice', reason: 'link-usda', cal: 260 }, { name: 'yogurt', reason: 'link-usda', cal: 60 }]);   // with the energy behind each
    expect(one('vitD', meal('100g salmon', 210)).confirm).toEqual([]);
  });
  it('counts calories the parser could not price as unknown, and never claims more than the meal\'s own calories', () => {
    expect(one('vitD', meal('100g salmon and a mystery stew', 800)).coverage.measured).toBeCloseTo(210 / 800);
    expect(one('vitD', meal('1000g salmon', 100)).coverage).toEqual({ measured: 1, estimated: 0, unknown: 0 });
  });
  it('handles a per-unit food that has micros', () => {
    const r = one('b12', meal('2 eggs', 144));
    expect(r.floor).toBeCloseTo(1);   // 2 eggs x 0.5 µg
    expect(r.coverage.measured).toBeCloseTo(1);
  });
});

describe('1.8 a per-gram look-alike on a per-item food', () => {
  it('converts with the food\'s grams per item: 3 eggs of 50 g at 0.016 µg/g is 2.4 µg, not 3 x 0.016', () => {
    const r = one('b12', meal('3 big eggs', 270));
    expect(r.likely).toBeCloseTo(2.4);
    expect(r.floor).toBe(0);
    expect(r.coverage).toEqual({ measured: 0, estimated: 1, unknown: 0 });
  });
  it('without grams per item it cannot use the look-alike: unknown, and the list says to add grams', () => {
    const r = one('b12', meal('3 egg whites', 51));
    expect(r.likely).toBe(0);
    expect(r.coverage.unknown).toBe(1);
    expect(r.verdict).toBe('cant-tell');
    expect(r.confirm).toEqual([{ name: 'egg white', reason: 'add-grams', cal: 51 }]);
  });
  it('a per-gram food uses its grams directly', () => {
    expect(one('calcium', meal('100g yogurt', 60)).likely).toBeCloseTo(110);
  });
});

describe('1.8 meal text no food matched', () => {
  it('is listed to confirm, so a "can\'t tell" always says what would fix it', () => {
    const r = one('vitD', meal('100g salmon and a protein bar', 410));   // 210 kcal priced; 200 kcal in the bar
    expect(r.coverage.unknown).toBeCloseTo(200 / 410);
    expect(r.verdict).toBe('cant-tell');
    expect(r.confirm).toHaveLength(1);
    expect(r.confirm[0]!.reason).toBe('not-in-your-foods');
    expect(r.confirm[0]!.name).toMatch(/protein bar/);
  });
  it('orders foods and unmatched text together by the energy behind them', () => {
    const r = one('vitD', meal('200g rice and a protein bar', 700));   // rice 260 kcal; the bar 440
    expect(r.confirm.map((c) => c.reason)).toEqual(['not-in-your-foods', 'link-usda']);
  });
});

describe('1.8 verdicts', () => {
  const iron = (grams: number) => one('iron', meal(`${grams}g ore`, grams)).verdict;   // male 30: EAR 6, RDA 8 mg, midpoint 7

  it('uses the EAR, the midpoint and the RDA', () => {
    expect([5.9, 6, 6.99, 7, 7.99, 8, 20].map(iron)).toEqual(['likely-low', 'possibly-low', 'possibly-low', 'probably-enough', 'probably-enough', 'enough', 'enough']);
  });
  it('says "can\'t tell" when over a third of the energy has no value, and never "low" from a bare floor', () => {
    expect(one('vitD', meal('100g salmon', 210), meal('200g rice', 260)).verdict).toBe('cant-tell');   // 55 % unknown: an 11 µg floor is not judged
    expect(one('calcium', meal('100g rice', 130)).verdict).toBe('cant-tell');   // 0 µg floor, no data at all
  });
  it('judges at exactly a third unknown and refuses just over it', () => {
    expect(one('vitD', meal('200g salmon', 630)).verdict).toBe('enough');       // 420 of 630 kcal known: unknown is exactly 1/3; 22 µg
    expect(one('vitD', meal('200g salmon', 640)).verdict).toBe('cant-tell');    // 34.4 % unknown
    const near = one('vitD', meal('100g salmon', 210), meal('150g rice', 195));   // about half unknown
    expect(near.coverage.unknown).toBeGreaterThan(0.45);
    expect(near.verdict).toBe('cant-tell');
  });
  it('lets estimates close the gap: a food with a look-alike is not unknown', () => {
    const r = one('b12', meal('200g yogurt', 120));   // all estimated: 0.8 µg of an EAR of 2.0
    expect(r.coverage.unknown).toBe(0);
    expect(r.verdict).toBe('likely-low');
  });
  it('AI-only nutrients say "enough" above the AI, otherwise only "can\'t be sure"', () => {
    expect(one('omega3', meal('100g salmon', 210)).verdict).toBe('enough');          // 2.1 g of 1.6
    expect(one('omega3', meal('50g salmon', 105)).verdict).toBe('cant-be-sure');     // 1.05 g: never "low"
    expect(one('vitK', meal('25g kale', 12.5)).verdict).toBe('enough');              // 120 µg of an AI of 120
    expect(one('vitK', meal('20g kale', 10)).verdict).toBe('cant-be-sure');
    expect(one('vitK', meal('20g kale', 10)).ear).toBeNull();
  });
  it('warns over a limit that applies to food, even with a lot unknown, but not for a supplement-only limit', () => {
    expect(one('iron', meal('100g ore', 100), meal('500g rice', 650))).toMatchObject({ verdict: 'over-limit', ul: 45, limitName: 'UL' });
    const mg = one('magnesium', meal('500g oats', 1900));   // 600 mg: above the supplement-only 350 mg
    expect(mg.verdict).toBe('enough');
    expect(mg.ul).toBeUndefined();
  });
  it('labels sodium\'s limit as a CDRR, and never says sodium is low', () => {
    expect(one('sodium', meal('1000g brine', 1000))).toMatchObject({ verdict: 'over-limit', ul: 2300, limitName: 'CDRR' });
    expect(one('sodium', meal('100g oats', 380)).verdict).toBe('cant-be-sure');   // 2 mg of an AI of 1,500: not "low"
  });
});

describe('1.8 reference by profile', () => {
  const eggs = meal('2 eggs', 144);
  it('uses the sex and age, with teens (18) and fractions (50.5)', () => {
    expect(row([day(20, eggs)], 'iron', { ...male30, sex: 'female', ageYears: 30 })).toMatchObject({ reference: 18, ear: 8.1 });
    expect(row([day(20, eggs)], 'iron', { ...male30, sex: 'female', ageYears: 18 })).toMatchObject({ reference: 15, ear: 7.9 });
    expect(row([day(20, eggs)], 'iron', { ...male30, sex: 'female', ageYears: 50.5 })).toMatchObject({ reference: 18 });
    expect(row([day(20, eggs)], 'iron', male30)).toMatchObject({ reference: 8, ear: 6 });
  });
  it('has no reference under 14 and says "can\'t tell"', () => {
    expect(row([day(20, eggs)], 'iron', { ...male30, ageYears: 13 })).toMatchObject({ reference: null, ear: null, verdict: 'cant-tell' });
  });
});

describe('1.8 foods you already eat', () => {
  it('suggests up to 3 of your own foods with the value: eaten first, then richest per calorie', () => {
    const r = one('iron', meal('200g rice', 260), meal('2 eggs', 144));
    expect(r.foods).toEqual(['egg', 'ore', 'kale']);   // egg was eaten; then ore (1/kcal), kale (0.03/kcal) — only 3
    expect(one('vitK', meal('200g rice', 260)).foods).toEqual(['kale']);
    expect(one('zinc', meal('200g rice', 260)).foods).toEqual([]);   // no food of its own has zinc
  });
});
