// 6.15 health-screen — tests for the view-models and the form checks (components are not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Food } from '../../0-core/0.1-data-model/index';
import { makeTable } from '../../1-nutrition/1.2-food-table/index';
import type { LabResult } from '../../3-progress/3.5-health/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { blankEntry, blankLab, contextFromForm, entryFromForm, entryRows, healthReport, jointSuggestion, labFromForm, labRows, vitaminRows } from './index';

const mac = (cal: number) => ({ cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
const foods: Food[] = [
  { key: 'salmon', per: 'g', source: 'reference', macros: mac(2.1), micros: { vitD: 0.11, b12: 0.03, omega3: 0.021 } },
  { key: 'rice', per: 'g', source: 'reference', macros: mac(1.3) },
  { key: 'yogurt', per: 'g', source: 'reference', macros: mac(0.6), ref: { fdcId: 1, name: 'Yogurt', micros: { b12: 0.004 } } },
];
const table = makeTable(foods, []);
const profile: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'maintain' };
const TODAY = '2030-10-20';
const meal = (name: string, cal: number) => ({ at: null, name, cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 });
const day = (...m: ReturnType<typeof meal>[]): Day => ({ ...emptyDay('2030-10-10'), meals: m });
const rowsFor = (days: Day[], labs: LabResult[] = [], context = {}) => {
  const r = healthReport({ days, table, profile, labs, context, today: TODAY });
  return vitaminRows(r.rows!);
};
const find = (rows: ReturnType<typeof rowsFor>, k: string) => rows.find((r) => r.nutrient === k)!;

describe('6.15 vitamins and minerals', () => {
  it('needs a profile for age and sex, and says so', () => {
    expect(healthReport({ days: [], table, profile: null, labs: [], context: {}, today: TODAY })).toEqual({ rows: null, empty: 'Add your age and sex under Targets to see vitamins and minerals.' });
  });
  it('shows a range, coverage and a verdict word per nutrient', () => {
    const rows = rowsFor([day(meal('100g salmon', 210), meal('200g yogurt', 120))]);
    expect(rows).toHaveLength(14);
    const b12 = find(rows, 'b12');   // 3 µg measured, 0.8 µg estimated, of 2.4
    expect(b12).toMatchObject({ label: 'Vitamin B12', verdict: 'Enough', range: '3–3.8 µg of 2.4', coverage: 'from food values 64 % · estimated 36 % · unknown 0 %' });
    expect(find(rows, 'vitD')).toMatchObject({ range: '11 µg of 15', coverage: 'from food values 64 % · estimated 0 % · unknown 36 %' });
  });
  it('lists what to confirm with the reason, and caps the list', () => {
    const rows = rowsFor([day(meal('100g salmon and 200g rice and a protein bar', 770))]);
    expect(find(rows, 'vitD')).toMatchObject({ verdict: "Can't tell yet", confirm: ['not in your foods: protein bar', 'rice: link a USDA food'] });
    const many = rowsFor([day(meal('100g rice', 130))]);
    expect(find(many, 'zinc').confirm).toEqual(['rice: link a USDA food']);
    expect(find(many, 'zinc').moreConfirm).toBe(0);
  });
  it('says plainly when calories do not match any food, instead of showing an empty list', () => {
    const r = find(rowsFor([day(meal('100g salmon', 600))]), 'vitD');   // the meal says 600 kcal; salmon accounts for 210, and no word is left over
    expect(r).toMatchObject({ verdict: "Can't tell yet", confirm: [], confirmEmpty: "logged calories don't match your foods" });
    expect(find(rowsFor([day(meal('100g salmon', 210))]), 'vitD').confirmEmpty).toBeNull();   // judged: nothing to say
  });
  it('shows "no logged days yet" with no complete days', () => {
    const rows = vitaminRows(healthReport({ days: [], table, profile, labs: [], context: {}, today: TODAY }).rows!);
    expect(find(rows, 'vitD')).toMatchObject({ range: 'no logged days yet', confirmEmpty: null, verdict: "Can't tell yet" });
  });
  it('puts a blood test first, and a re-test note on an old one', () => {
    const lab = (date: string): LabResult => ({ id: 'l', test: 'Vitamin D 25-OH', value: 18, unit: 'ng/mL', date, note: '' });
    expect(find(rowsFor([day(meal('100g salmon', 210))], [lab('2030-10-12')]), 'vitD')).toMatchObject({ verdict: 'Measured by blood test', range: '18 ng/mL · blood test 12 Oct', foodLine: 'from food: 11 µg of 15', lab: null });
    expect(find(rowsFor([day(meal('100g rice', 130))], [lab('2030-02-12')]), 'vitD')).toMatchObject({ verdict: "Can't tell yet", lab: 'last blood test 12 Feb 2030: 18 ng/mL, re-test suggested' });
  });
  it('carries the context line and the nutrient note', () => {
    const rows = rowsFor([day(meal('100g salmon', 210))], [], { latitude: 47, vegan: true });
    expect(find(rows, 'vitD').context).toMatch(/Winter at your latitude/);
    expect(find(rows, 'b12').context).toMatch(/ask your doctor or a dietitian/);
    expect(find(rows, 'folate').note).toMatch(/Total folate is used when DFE is not reported/);
  });
  it('names sodium\'s limit a CDRR', () => {
    const salty: Food = { key: 'brine', per: 'g', source: 'reference', macros: mac(1), micros: { sodium: 3 } };
    const r = vitaminRows(healthReport({ days: [day(meal('1000g brine', 1000))], table: makeTable([salty], []), profile, labs: [], context: {}, today: TODAY }).rows!);
    expect(find(r, 'sodium').verdict).toBe('Over the CDRR');
  });
});

describe('6.15 lab results and entries', () => {
  it('lists labs newest first with value, unit, date and note', () => {
    const labs: LabResult[] = [{ id: 'a', test: 'Ferritin', value: 40, unit: 'ng/mL', date: '2030-01-01', note: '' }, { id: 'b', test: 'B12', value: 400, unit: 'pg/mL', date: '2030-05-01', note: 'fasting' }];
    expect(labRows(labs)).toEqual([{ id: 'b', title: 'B12', meta: '400 pg/mL · 2030-05-01 · fasting' }, { id: 'a', title: 'Ferritin', meta: '40 ng/mL · 2030-01-01' }]);
  });
  it('lists active entries first, then the rest, with the joint', () => {
    const e = (id: string, o = {}) => ({ id, kind: 'injury' as const, title: id, status: 'active' as const, start: '2030-01-02', notes: '', ...o });
    const r = entryRows([e('old', { status: 'closed', end: '2030-01-09' }), e('knee', { joint: 'knee' }), e('future', { start: '2030-11-01' })], TODAY);
    expect(r.rows.map((x) => [x.id, x.active, x.joint])).toEqual([['knee', true, 'knee'], ['future', false, null], ['old', false, null]]);
    expect(r.rows[2]!.dates).toBe('2030-01-02 → 2030-01-09');
    expect(r.empty).toBeNull();
    expect(entryRows([], TODAY).empty).toMatch(/No injuries, illnesses or protocols yet/);
  });
});

describe('6.15 forms', () => {
  it('suggests the joint a title points to, for the user to confirm', () => {
    expect(jointSuggestion('Sore knee', '', TODAY)).toEqual(['knee']);
    expect(jointSuggestion('Shoulder impingement', '', TODAY)).toEqual(['shoulder', 'shoulder-overhead']);
    expect(jointSuggestion('Aches', 'tennis elbow', TODAY)).toEqual(['elbow']);
    expect(jointSuggestion('Mystery pain', '', TODAY)).toEqual([]);
  });
  it('builds an entry: a joint only for an injury, empty text trimmed away', () => {
    expect(entryFromForm({ ...blankEntry(TODAY), title: ' Sore knee ', joint: 'knee' })).toEqual({ kind: 'injury', title: 'Sore knee', status: 'active', start: TODAY, notes: '', joint: 'knee' });
    expect(entryFromForm({ ...blankEntry(TODAY), kind: 'illness', title: 'Cold', joint: 'knee' })).not.toHaveProperty('joint');
    expect(entryFromForm({ ...blankEntry(TODAY), title: 'x' })).not.toHaveProperty('joint');
  });
  it('checks a lab form in plain words', () => {
    const ok = { ...blankLab(TODAY), test: 'Ferritin', value: '40.5', unit: 'ng/mL' };
    expect(labFromForm(ok, TODAY)).toEqual({ lab: { test: 'Ferritin', value: 40.5, unit: 'ng/mL', date: TODAY, note: '' } });
    expect(labFromForm({ ...ok, test: '' }, TODAY)).toEqual({ error: 'Name the test.' });
    for (const value of ['', 'abc', '-1', '1e3', '0x10']) expect(labFromForm({ ...ok, value }, TODAY)).toEqual({ error: 'The value must be a number.' });
    expect(labFromForm({ ...ok, unit: ' ' }, TODAY)).toEqual({ error: 'Add the unit, as on the result.' });
    expect(labFromForm({ ...ok, date: '2030-10-21' }, TODAY)).toEqual({ error: "The date can't be in the future." });
    expect(labFromForm({ ...ok, date: TODAY }, TODAY)).toHaveProperty('lab');   // today is fine
  });
  it('checks the context form: latitude -90 to 90, optional', () => {
    expect(contextFromForm('47.5', true)).toEqual({ context: { latitude: 47.5, vegan: true } });
    expect(contextFromForm('', false)).toEqual({ context: {} });
    expect(contextFromForm('-33', false)).toEqual({ context: { latitude: -33 } });
    for (const t of ['91', '-91', 'north', '1e1']) expect(contextFromForm(t, false)).toEqual({ error: 'Latitude is a number from -90 to 90.' });
  });
});
