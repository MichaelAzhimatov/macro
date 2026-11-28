// 4.5 nutrients — daily reference amounts for adults (19+), by sex and age band, as data.
// Source: National Academies of Sciences, Engineering, and Medicine, Dietary Reference Intakes tables (RDA/AI and Tolerable Upper
// Intake Levels); sodium and potassium from the 2019 DRI report; cross-check: NIH Office of Dietary Supplements fact sheets.
// STATUS: values to be verified by the checker (row by row) before release. Pregnancy and lactation are not covered.
import type { MicroKey } from '../../0-core/0.1-data-model/index';

export type Sex = 'male' | 'female';
interface Band { sex: Sex | 'any'; from: number; to: number; value: number; ul?: number }
interface Entry {
  type: 'RDA' | 'AI';
  ulFromFood: boolean;    // does the limit apply to nutrient from food, or only to supplements / fortification?
  lowMatters: boolean;    // false where being under the reference is not a gap to flag (sodium)
  note?: string;
  bands: Band[];
}

const ALL = (value: number, ul?: number): Band[] => [{ sex: 'any', from: 19, to: 200, value, ...(ul === undefined ? {} : { ul }) }];
const MF = (m: number, f: number, ul?: number): Band[] => [
  { sex: 'male', from: 19, to: 200, value: m, ...(ul === undefined ? {} : { ul }) }, { sex: 'female', from: 19, to: 200, value: f, ...(ul === undefined ? {} : { ul }) },
];
const age = (sex: Sex | 'any', cuts: [number, number, number, number?][]): Band[] =>   // [from, to, value, ul]
  cuts.map(([from, to, value, ul]) => ({ sex, from, to, value, ...(ul === undefined ? {} : { ul }) }));

export const DRI: Record<MicroKey, Entry> = {
  vitA: { type: 'RDA', ulFromFood: false, lowMatters: true, note: 'µg RAE; the upper limit (3,000) is for preformed vitamin A from supplements', bands: MF(900, 700, 3000) },
  vitC: { type: 'RDA', ulFromFood: true, lowMatters: true, bands: MF(90, 75, 2000) },
  vitD: { type: 'RDA', ulFromFood: true, lowMatters: true, bands: age('any', [[19, 70, 15, 100], [71, 200, 20, 100]]) },
  vitE: { type: 'RDA', ulFromFood: false, lowMatters: true, note: 'mg alpha-tocopherol; the upper limit (1,000) is for supplements', bands: ALL(15, 1000) },
  vitK: { type: 'AI', ulFromFood: false, lowMatters: true, bands: MF(120, 90) },
  b12: { type: 'RDA', ulFromFood: false, lowMatters: true, bands: ALL(2.4) },
  folate: { type: 'RDA', ulFromFood: false, lowMatters: true, note: 'µg DFE; the upper limit (1,000) is for synthetic folic acid', bands: ALL(400, 1000) },
  iron: { type: 'RDA', ulFromFood: true, lowMatters: true, bands: [...age('male', [[19, 200, 8, 45]]), ...age('female', [[19, 50, 18, 45], [51, 200, 8, 45]])] },
  calcium: {
    type: 'RDA', ulFromFood: true, lowMatters: true,
    bands: [...age('male', [[19, 50, 1000, 2500], [51, 70, 1000, 2000], [71, 200, 1200, 2000]]), ...age('female', [[19, 50, 1000, 2500], [51, 200, 1200, 2000]])],
  },
  magnesium: {
    type: 'RDA', ulFromFood: false, lowMatters: true, note: 'the upper limit (350) is for supplements',
    bands: [...age('male', [[19, 30, 400, 350], [31, 200, 420, 350]]), ...age('female', [[19, 30, 310, 350], [31, 200, 320, 350]])],
  },
  potassium: { type: 'AI', ulFromFood: false, lowMatters: true, bands: MF(3400, 2600) },
  zinc: { type: 'RDA', ulFromFood: true, lowMatters: true, bands: MF(11, 8, 40) },
  sodium: {
    type: 'AI', ulFromFood: true, lowMatters: false,
    note: 'adequate intake; the 2,300 mg limit is the Chronic Disease Risk Reduction level, not a tolerable upper intake level',
    bands: age('any', [[19, 50, 1500, 2300], [51, 70, 1300, 2300], [71, 200, 1200, 2300]]),
  },
  omega3: {
    type: 'AI', ulFromFood: false, lowMatters: true,
    note: 'the adequate intake is for alpha-linolenic acid (ALA); EPA and DHA have no reference value of their own',
    bands: MF(1.6, 1.1),
  },
};

/** The reference for an adult, or null (under 19, or no band): the report then says "no reference". */
export function reference(key: MicroKey, sex: Sex, ageYears: number) {
  const e = DRI[key];
  const b = e.bands.find((x) => (x.sex === 'any' || x.sex === sex) && ageYears >= x.from && ageYears <= x.to);
  return b ? { value: b.value, ...(b.ul === undefined ? {} : { ul: b.ul }), type: e.type, ulFromFood: e.ulFromFood, lowMatters: e.lowMatters, ...(e.note ? { note: e.note } : {}) } : null;
}
