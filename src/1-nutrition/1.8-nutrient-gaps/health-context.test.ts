// 1.8 nutrient-gaps — tests: blood tests over the food verdict, and context lines
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import type { LabResult } from '../../3-progress/3.5-health/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { makeTable } from '../1.2-food-table/index';
import { addHealthContext, nutrientReport } from './index';
import { contextLine } from './context';
import { labsByNutrient, shortDate } from './labs';

const table = makeTable([{ key: 'rice', per: 'g', source: 'reference', macros: { cal: 1.3, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } }], []);
const profile: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'maintain' };
const day: Day = { ...emptyDay('2030-10-01'), meals: [{ at: null, name: '100g rice', cal: 130, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 }] };
const TODAY = '2030-10-20';
const lab = (o: Partial<LabResult> = {}): LabResult => ({ id: 'l', test: 'Vitamin D 25-OH', value: 18, unit: 'ng/mL', date: '2030-10-12', note: '', ...o });
const rows = (labs: LabResult[], context = {}, today = TODAY) => addHealthContext(nutrientReport([day], table, profile, today), { labs, context, today });
const row = (r: ReturnType<typeof rows>, k: string) => r.find((x) => x.nutrient === k)!;

describe('1.8 blood tests', () => {
  it('a result within 6 months replaces the food verdict, in its own words, and keeps the food numbers', () => {
    const r = row(rows([lab()]), 'vitD');
    expect(r).toMatchObject({ verdict: 'measured', foodVerdict: 'cant-tell', lab: { text: '18 ng/mL', date: '12 Oct', fresh: true } });
    expect(r.coverage.unknown).toBe(1);   // the food side is still there to show
    expect(r.retest).toBeUndefined();
  });
  it('an older result leaves the food verdict and suggests a re-test', () => {
    const r = row(rows([lab({ date: '2030-03-01' })]), 'vitD');
    expect(r.verdict).toBe('cant-tell');
    expect(r).toMatchObject({ retest: true, lab: { fresh: false, date: '1 Mar 2030', text: '18 ng/mL' } });
    expect(r.foodVerdict).toBeUndefined();
  });
  it('exactly 6 months ago still counts; a day older does not; a result dated in the future is ignored', () => {
    expect(row(rows([lab({ date: '2030-04-20' })]), 'vitD').verdict).toBe('measured');
    expect(row(rows([lab({ date: '2030-04-19' })]), 'vitD').retest).toBe(true);
    expect(row(rows([lab({ date: '2030-10-21' })]), 'vitD').lab).toBeUndefined();
    expect(labsByNutrient([lab({ date: '2030-08-31' })], '2031-02-28').vitD?.fresh).toBe(true);   // end of month: 6 months before 28 Feb is 28 Aug
  });
  it('uses the newest result for a nutrient', () => {
    const r = row(rows([lab({ id: 'a', date: '2030-09-01', value: 10 }), lab({ id: 'b', date: '2030-10-12', value: 30 })]), 'vitD');
    expect(r.lab?.text).toBe('30 ng/mL');
  });
  it('maps ferritin to iron and B12 to b12, by common spellings, and ignores other tests', () => {
    const r = rows([lab({ id: 'f', test: 'Ferritin', value: 40, unit: 'ng/mL' }), lab({ id: 'b', test: 'Vitamin B-12', value: 400, unit: 'pg/mL' }), lab({ id: 'c', test: 'Cobalamin', date: '2030-01-01', value: 1, unit: 'x' }), lab({ id: 'x', test: 'TSH', value: 2, unit: 'mIU/L' })]);
    expect(row(r, 'iron')).toMatchObject({ verdict: 'measured', lab: { text: '40 ng/mL' } });
    expect(row(r, 'b12').lab?.text).toBe('400 pg/mL');   // the newer B12 result, not the old cobalamin one
    expect(r.filter((x) => x.lab).length).toBe(2);   // iron and b12 only: TSH is not mapped, and the old cobalamin result is the same nutrient
  });
  it('knows the usual spellings of a vitamin D test', () => {
    for (const test of ['25(OH)D', '25-OH-D', '25 OH vitamin D', 'Vit D', 'Vit. D 25-OH', 'Calcidiol', '25-hydroxy vitamin D', 'Vitamin D, 25-Hydroxy', 'VITAMIN D3']) {
      expect(labsByNutrient([lab({ test })], TODAY).vitD?.text, test).toBe('18 ng/mL');
    }
  });
  it('does not take vitamin D binding protein, or unrelated tests, for a vitamin D level', () => {
    for (const test of ['Vitamin D binding protein', 'Vitamin D-binding globulin', 'TSH', 'Serum iron', 'Transferrin saturation', 'Folate', 'Vitamin C']) {
      expect(labsByNutrient([lab({ test })], TODAY).vitD, test).toBeUndefined();
    }
    expect(labsByNutrient([lab({ test: 'Serum iron' }), lab({ id: 'f', test: 'Folate' })], TODAY)).toEqual({});   // only ferritin maps to iron; folate is not mapped
  });
  it('does not touch a nutrient with no test', () => {
    expect(row(rows([lab()]), 'zinc')).not.toHaveProperty('lab');
    expect(row(rows([lab()]), 'zinc').verdict).toBe('cant-tell');
  });
  it('formats dates', () => {
    expect(shortDate('2030-10-02')).toBe('2 Oct');
    expect(shortDate('2030-12-25', true)).toBe('25 Dec 2030');
  });
});

describe('1.8 context lines', () => {
  it('vitamin D: winter above 37 degrees north (Oct to Mar)', () => {
    expect(contextLine('vitD', { latitude: 47 }, '2030-12-10')).toMatch(/Winter at your latitude/);
    expect(contextLine('vitD', { latitude: 47 }, '2030-03-31')).toMatch(/Winter at your latitude/);
    expect(contextLine('vitD', { latitude: 47 }, '2030-04-01')).toBeNull();
    expect(contextLine('vitD', { latitude: 47 }, '2030-07-10')).toBeNull();
    expect(contextLine('vitD', { latitude: 30 }, '2030-12-10')).toBeNull();      // too far south of 37
    expect(contextLine('vitD', { latitude: 37 }, '2030-12-10')).toBeNull();      // above, not at
  });
  it('vitamin D: the seasons flip in the southern hemisphere', () => {
    expect(contextLine('vitD', { latitude: -40 }, '2030-07-10')).toMatch(/Winter at your latitude/);
    expect(contextLine('vitD', { latitude: -40 }, '2030-12-10')).toBeNull();
  });
  it('vitamin D: with no latitude, a gentle line any month', () => {
    for (const d of ['2030-01-10', '2030-07-10']) expect(contextLine('vitD', {}, d)).toMatch(/also comes from sunlight/);
  });
  it('B12 only for a vegan profile', () => {
    expect(contextLine('b12', { vegan: true }, TODAY)).toMatch(/ask your doctor or a dietitian/);
    expect(contextLine('b12', {}, TODAY)).toBeNull();
    expect(contextLine('b12', { vegan: false }, TODAY)).toBeNull();
  });
  it('has no line for other nutrients, and never a dose', () => {
    expect(contextLine('zinc', { latitude: 50, vegan: true }, TODAY)).toBeNull();
    for (const l of [contextLine('vitD', { latitude: 50 }, '2030-12-10'), contextLine('vitD', {}, TODAY), contextLine('b12', { vegan: true }, TODAY)]) {
      expect(l).not.toMatch(/\d+\s*(mg|µg|mcg|iu|g)\b/i);
    }
  });
  it('lands on the rows', () => {
    const r = rows([], { latitude: 47, vegan: true }, '2030-12-10');
    expect(row(r, 'vitD').context).toMatch(/Winter at your latitude/);
    expect(row(r, 'b12').context).toMatch(/B12 comes almost only/);
    expect(row(r, 'iron')).not.toHaveProperty('context');
  });
});
