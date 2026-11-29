// 1.8 nutrient-gaps — a recent blood test beats the food estimate for the nutrient it measures; an old one prompts a re-test
import type { MicroKey } from '../../0-core/0.1-data-model/index';
import type { LabResult } from '../../3-progress/3.5-health/index';

/** Which lab tests measure which nutrient, by their usual spellings. Only these three are mapped; any other test the user adds (serum iron, transferrin, folate ...)
 *  is listed but never mapped or interpreted. "Vitamin D binding protein" is not a vitamin D level. */
const LAB_TESTS: { nutrient: MicroKey; match: RegExp; not?: RegExp }[] = [
  { nutrient: 'vitD', match: /vitamin\s*d|\bvit\.?\s*d\b|25\s*[-\s]?\(?\s*oh\s*\)?\s*[-\s]?d?|25[-\s]?hydroxy|calcidiol/i, not: /binding/i },
  { nutrient: 'iron', match: /ferritin/i },
  { nutrient: 'b12', match: /b[-\s]?12|cobalamin/i },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Oct", or "12 Mar 2030" when the year matters. */
export const shortDate = (iso: string, withYear = false): string => `${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1]}${withYear ? ` ${iso.slice(0, 4)}` : ''}`;

/** The date `n` calendar months before `iso` (a day that does not exist there, such as 31 Feb, becomes the month's last day). */
function monthsBefore(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z'), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
}

export interface LabInfo { text: string; date: string; fresh: boolean }

/** The newest result (not in the future) for each nutrient a test measures; fresh = within the last 6 months. No interpretation: the value is shown as typed. */
export function labsByNutrient(labs: LabResult[], today: string): Partial<Record<MicroKey, LabInfo>> {
  const cutoff = monthsBefore(today, 6);
  const out: Partial<Record<MicroKey, LabInfo>> = {};
  for (const l of [...labs].filter((x) => x.date <= today).sort((a, b) => b.date.localeCompare(a.date))) {
    const hit = LAB_TESTS.find((t) => t.match.test(l.test) && !t.not?.test(l.test));
    if (!hit || out[hit.nutrient]) continue;
    const fresh = l.date >= cutoff;
    out[hit.nutrient] = { text: `${l.value} ${l.unit}`, date: shortDate(l.date, !fresh), fresh };
  }
  return out;
}
