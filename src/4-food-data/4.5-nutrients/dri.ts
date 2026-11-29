// 4.5 nutrients — daily reference amounts for ages 14 and up, by sex and age band, as data: RDA or AI, EAR (where there is one), upper limit.
// Source: National Academies of Sciences, Engineering, and Medicine, Dietary Reference Intakes tables (RDA/AI, EAR and Tolerable Upper
// Intake Levels); sodium and potassium from the 2019 DRI report; cross-check: NIH Office of Dietary Supplements fact sheets.
// STATUS: adult values checked against the National Academies DRI tables (2026-11-28, controller); the 14-18 rows and every EAR are for the
// controller to re-check. Pregnancy and lactation not covered.
import type { MicroKey } from '../../0-core/0.1-data-model/index';

export type Sex = 'male' | 'female';
/** [from age, RDA or AI, EAR, upper limit]. A band applies from its age up to the next band's age (so 50.5 is in the 19-50 band); the last one has no end. */
type Row = [from: number, value: number, ear?: number, ul?: number];
interface Band { sex: Sex | 'any'; from: number; value: number; ear?: number; ul?: number }
interface Entry {
  type: 'RDA' | 'AI';     // an AI has no EAR: it can only say "enough" above it, never "low" below it
  ulFromFood: boolean;    // does the limit apply to nutrient from food, or only to supplements / fortification?
  limitName: 'UL' | 'CDRR';
  lowMatters: boolean;    // false where being under the reference is not a gap to flag (sodium)
  note?: string;
  bands: Band[];
}

const band = (sex: Sex | 'any') => ([from, value, ear, ul]: Row): Band => ({ sex, from, value, ...(ear === undefined ? {} : { ear }), ...(ul === undefined ? {} : { ul }) });
const both = (any: Row[]): Band[] => any.map(band('any'));
const mf = (m: Row[], f: Row[]): Band[] => [...m.map(band('male')), ...f.map(band('female'))];
const entry = (type: Entry['type'], bands: Band[], o: Partial<Entry> = {}): Entry => ({ type, ulFromFood: true, limitName: 'UL', lowMatters: true, bands, ...o });

export const DRI: Record<MicroKey, Entry> = {
  vitA: entry('RDA', mf([[14, 900, 630, 2800], [19, 900, 625, 3000]], [[14, 700, 485, 2800], [19, 700, 500, 3000]]),
    { ulFromFood: false, note: 'µg RAE; the upper limit is for preformed vitamin A from supplements' }),
  vitC: entry('RDA', mf([[14, 75, 63, 1800], [19, 90, 75, 2000]], [[14, 65, 56, 1800], [19, 75, 60, 2000]])),
  vitD: entry('RDA', both([[14, 15, 10, 100], [71, 20, 10, 100]])),
  vitE: entry('RDA', both([[14, 15, 12, 800], [19, 15, 12, 1000]]), { ulFromFood: false, note: 'mg alpha-tocopherol; the upper limit is for supplements' }),
  vitK: entry('AI', mf([[14, 75], [19, 120]], [[14, 75], [19, 90]]), { ulFromFood: false }),
  b12: entry('RDA', both([[14, 2.4, 2.0]]), { ulFromFood: false }),
  folate: entry('RDA', both([[14, 400, 330, 800], [19, 400, 320, 1000]]), { ulFromFood: false, note: 'µg DFE; the upper limit is for synthetic folic acid. Total folate is used when DFE is not reported; it understates fortified foods (folic acid counts 1.7×)' }),
  iron: entry('RDA', mf([[14, 11, 7.7, 45], [19, 8, 6, 45]], [[14, 15, 7.9, 45], [19, 18, 8.1, 45], [51, 8, 5, 45]])),
  calcium: entry('RDA', mf(
    [[14, 1300, 1100, 3000], [19, 1000, 800, 2500], [51, 1000, 800, 2000], [71, 1200, 1000, 2000]],
    [[14, 1300, 1100, 3000], [19, 1000, 800, 2500], [51, 1200, 1000, 2000]])),
  magnesium: entry('RDA', mf([[14, 410, 340, 350], [19, 400, 330, 350], [31, 420, 350, 350]], [[14, 360, 300, 350], [19, 310, 255, 350], [31, 320, 265, 350]]),
    { ulFromFood: false, note: 'the upper limit is for magnesium from supplements' }),
  potassium: entry('AI', mf([[14, 3000], [19, 3400]], [[14, 2300], [19, 2600]]), { ulFromFood: false }),
  zinc: entry('RDA', mf([[14, 11, 8.5, 34], [19, 11, 9.4, 40]], [[14, 9, 7.3, 34], [19, 8, 6.8, 40]])),
  sodium: entry('AI', both([[14, 1500, undefined, 2300]]), {
    limitName: 'CDRR', lowMatters: false,
    note: 'adequate intake; the 2,300 mg limit is the Chronic Disease Risk Reduction level, not a tolerable upper intake level',
  }),
  omega3: entry('AI', mf([[14, 1.6]], [[14, 1.1]]), {
    ulFromFood: false, note: 'the adequate intake is for alpha-linolenic acid (ALA); EPA and DHA have no reference value of their own',
  }),
};

/** The reference for age 14 and up (any age with a fraction counts as that year), or null: the report then says "no reference". */
export function reference(key: MicroKey, sex: Sex, ageYears: number) {
  const e = DRI[key];
  const b = e.bands.filter((x) => (x.sex === 'any' || x.sex === sex) && ageYears >= x.from).sort((a, c) => c.from - a.from)[0];
  if (!b) return null;
  return {
    value: b.value, type: e.type, ulFromFood: e.ulFromFood, limitName: e.limitName, lowMatters: e.lowMatters,
    ...(b.ear === undefined ? {} : { ear: b.ear }), ...(b.ul === undefined ? {} : { ul: b.ul }), ...(e.note ? { note: e.note } : {}),
  };
}
