// 4.5 nutrients — the vitamins and minerals we track: labels, units, and which USDA FoodData Central ids feed them
import type { MicroKey } from '../../0-core/0.1-data-model/index';

export const MICROS: Record<MicroKey, { label: string; unit: 'µg' | 'mg' | 'g' }> = {
  vitA: { label: 'Vitamin A', unit: 'µg' },       // RAE
  vitC: { label: 'Vitamin C', unit: 'mg' },
  vitD: { label: 'Vitamin D', unit: 'µg' },
  vitE: { label: 'Vitamin E', unit: 'mg' },       // alpha-tocopherol
  vitK: { label: 'Vitamin K', unit: 'µg' },
  b12: { label: 'Vitamin B12', unit: 'µg' },
  folate: { label: 'Folate', unit: 'µg' },        // DFE
  iron: { label: 'Iron', unit: 'mg' },
  calcium: { label: 'Calcium', unit: 'mg' },
  magnesium: { label: 'Magnesium', unit: 'mg' },
  potassium: { label: 'Potassium', unit: 'mg' },
  zinc: { label: 'Zinc', unit: 'mg' },
  sodium: { label: 'Sodium', unit: 'mg' },
  omega3: { label: 'Omega-3', unit: 'g' },        // EPA + DHA + ALA
};

/** Columns the USDA build fills, per 100 g. Omega-3 is ALA (1404, else 1270 "18:3 undifferentiated") plus EPA and DHA, and is unknown unless ALA is known.
 *  `vitD_iu` (labels often give IU) is /40 into `vitD` when D is not given in µg; `folate_total` (1177) is used when DFE (1190) is missing. */
export const FDC_COLUMNS: Record<number, string> = {
  1106: 'vitA', 1162: 'vitC', 1114: 'vitD', 1109: 'vitE', 1185: 'vitK', 1178: 'b12', 1190: 'folate',
  1089: 'iron', 1087: 'calcium', 1090: 'magnesium', 1092: 'potassium', 1095: 'zinc', 1093: 'sodium',
  1278: 'omega3_epa', 1272: 'omega3_dha', 1404: 'omega3_ala', 1270: 'omega3_ala2', 1110: 'vitD_iu', 1177: 'folate_total',
};
export const HELPER_COLUMNS = ['omega3_epa', 'omega3_dha', 'omega3_ala', 'omega3_ala2', 'vitD_iu', 'folate_total'] as const;
