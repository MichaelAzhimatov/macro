// 6.15 health-screen — tests for the vitamins card layout (components are not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, MICRO_KEYS, type Day, type Food, type MicroKey } from '../../0-core/0.1-data-model/index';
import type { HealthRow, Verdict } from '../../1-nutrition/1.8-nutrient-gaps/index';
import { makeTable } from '../../1-nutrition/1.2-food-table/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { healthReport, vitaminView } from './index';

const mac = (cal: number) => ({ cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
const profile: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'maintain' };
const TODAY = '2030-10-20';
const meal = (name: string, cal: number) => ({ at: null, name, cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 });
const view = (days: Day[], foods: Food[]) => vitaminView(healthReport({ days, table: makeTable(foods, []), profile, labs: [], context: {}, today: TODAY }).rows!);
const day = (...m: ReturnType<typeof meal>[]): Day => ({ ...emptyDay('2030-10-10'), meals: m });
const plain = (key: string, cal = 1.3): Food => ({ key, per: 'g', source: 'reference', macros: mac(cal) });

/** A report row with the verdict given, for the layout tests. */
const row = (nutrient: MicroKey, verdict: Verdict, o: Partial<HealthRow> = {}): HealthRow => ({
  nutrient, floor: 5, likely: 6, coverage: { measured: 0.6, estimated: 0.3, unknown: 0.1 }, reference: 8, ear: 6, verdict, confirm: [], foods: [], ...o,
});
const names = (rows: HealthRow[]) => vitaminView(rows).rows.map((r) => r.nutrient);

describe('6.15 the "to see your vitamins" list', () => {
  const foods = [plain('salmon', 2.1), plain('rice'), plain('yogurt', 0.6)];
  it('is one list across nutrients, biggest energy first, in plain words', () => {
    const v = view([day(meal('100g salmon and 200g rice and 100g yogurt and a protein bar', 770))], foods);
    expect(v.see!.items).toEqual([
      'rice: link it to a USDA food so its vitamins can be estimated',
      '"protein bar" is not in your foods: add it',
      'salmon: link it to a USDA food so its vitamins can be estimated',
      'yogurt: link it to a USDA food so its vitamins can be estimated',
    ]);
    expect(v.see!.more).toBe(0);
    expect(v.see!.note).toBeNull();
  });
  it('shows at most 5, then how many more', () => {
    const many = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf'].map((k, i) => plain(k, 1 + i * 0.1));
    const v = view([day(meal(many.map((f) => `100g ${f.key}`).join(' and '), 770))], many);
    expect(v.see!.items).toHaveLength(5);
    expect(v.see!.more).toBe(2);
    expect(v.see!.items[0]).toMatch(/^golf:/);   // the most energy
  });
  it('asks for the grams where a look-alike is linked but the item size is not', () => {
    const egg: Food = { key: 'egg white', per: 'unit', source: 'reference', macros: mac(17), ref: { fdcId: 2, name: 'Egg white', micros: { b12: 0.016 } } };
    const v = view([day(meal('3 egg whites', 51))], [egg]);
    expect(v.see!.items).toEqual(['egg white: add the grams in one item']);   // cheaper than linking, and wins when both apply
  });
  it('says so when there are no logged days, or the calories match no food', () => {
    expect(view([], foods).see).toMatchObject({ items: [], note: 'Log a few days of meals to see your vitamins.' });
    const full: Food = { ...plain('superfood', 2.1), micros: Object.fromEntries(MICRO_KEYS.map((k) => [k, 0.01])) };   // every value known, so nothing is left to confirm
    expect(view([day(meal('100g superfood', 600))], [full]).see).toMatchObject({ items: [], note: expect.stringMatching(/calories don't match your foods/) });   // 210 of 600 kcal accounted for
  });
  it('is absent when everything can be judged', () => {
    expect(vitaminView(MICRO_KEYS.map((k) => row(k, 'enough'))).see).toBeNull();
    expect(vitaminView(MICRO_KEYS.map((k) => row(k, 'enough'))).undecided).toBeNull();
  });
});

describe('6.15 compact rows', () => {
  it('orders over limit and likely low first, then possibly low, blood test, enough, probably enough, can\'t be sure', () => {
    const rows = [row('zinc', 'enough'), row('iron', 'possibly-low'), row('vitC', 'over-limit'), row('b12', 'measured'), row('vitD', 'likely-low'), row('calcium', 'probably-enough'), row('vitK', 'cant-be-sure'), row('vitA', 'cant-tell')];
    expect(names(rows)).toEqual(['vitC', 'vitD', 'iron', 'b12', 'zinc', 'calcium', 'vitK']);
  });
  it('gives each a badge tone: good, low, high or muted', () => {
    const tone = (v: Verdict) => vitaminView([row('iron', v)]).rows[0]!.badge;
    expect(tone('enough')).toEqual({ text: 'Enough', tone: 'good' });
    expect(tone('probably-enough').tone).toBe('good');
    expect(tone('measured')).toEqual({ text: 'Blood test', tone: 'muted' });   // a lab value is never judged good or low by the app
    expect(tone('possibly-low').tone).toBe('low');
    expect(tone('likely-low')).toEqual({ text: 'Likely low', tone: 'low' });
    expect(tone('over-limit')).toEqual({ text: 'Over limit', tone: 'high' });
    expect(tone('cant-be-sure')).toEqual({ text: "Can't be sure", tone: 'muted' });
  });
  it('names a sodium limit a CDRR', () => {
    expect(vitaminView([row('sodium', 'over-limit', { limitName: 'CDRR', ul: 2300 })]).rows[0]!.badge.text).toBe('Over CDRR');
  });
  it('keeps the range on one line and the rest as details to expand', () => {
    const r = vitaminView([row('vitD', 'measured', { lab: { text: '18 ng/mL', date: '12 Oct', fresh: true }, context: 'Winter at your latitude.', note: 'a note' })]).rows[0]!;
    expect(r).toMatchObject({ label: 'Vitamin D', range: '18 ng/mL · blood test 12 Oct' });   // the blood test is the headline, as typed
    expect(r.details).toEqual(['from food: 5–6 µg of 8', 'from food values 60 % · estimated 30 % · unknown 10 %', 'Winter at your latitude.', 'a note']);
    const food = vitaminView([row('iron', 'enough')]).rows[0]!;
    expect(food.range).toBe('5–6 mg of 8');
    expect(food.details).toEqual(['from food values 60 % · estimated 30 % · unknown 10 %']);
  });
  it('shows a re-test suggestion on an old blood test', () => {
    const r = vitaminView([row('vitD', 'enough', { retest: true, lab: { text: '18 ng/mL', date: '12 Mar 2030', fresh: false } })]).rows[0]!;
    expect(r.details[1]).toBe('last blood test 12 Mar 2030: 18 ng/mL, re-test suggested');
    expect(r.range).toBe('5–6 µg of 8');   // the food numbers stay the headline when the test is old
  });
});

describe('6.15 what cannot be told yet', () => {
  const confirm = [{ name: 'rice', reason: 'link-usda' as const, cal: 260 }];
  it('is one line, with the vitamins by letter, pointing at the list above', () => {
    const v = vitaminView([row('vitA', 'cant-tell', { confirm }), row('vitC', 'cant-tell', { confirm }), row('folate', 'cant-tell', { confirm }), row('iron', 'cant-tell', { confirm }), row('zinc', 'enough')]);
    expect(v.undecided).toBe("Can't tell yet: vitamin A, C, folate, iron — confirm the foods above");
    expect(v.rows.map((r) => r.nutrient)).toEqual(['zinc']);   // none of them is a row of its own
  });
  it('has no pointer when there is nothing listed to confirm', () => {
    expect(vitaminView([row('iron', 'cant-tell', { likely: 0 })]).undecided).toBe("Can't tell yet: iron");
  });
});
