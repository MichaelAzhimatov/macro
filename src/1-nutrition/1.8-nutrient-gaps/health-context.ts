// 1.8 nutrient-gaps — puts blood tests and context lines on the report rows (the food report itself is unchanged)
import type { LabResult } from '../../3-progress/3.5-health/index';
import { contextLine, type HealthContext } from './context';
import { labsByNutrient } from './labs';
import type { HealthRow, NutrientRow } from './report';

/** A blood test within 6 months replaces the food verdict (`measured`, with the test's own words kept in `lab`); an older one leaves the food verdict and adds `retest`. */
export function addHealthContext(rows: NutrientRow[], o: { labs: LabResult[]; context: HealthContext; today: string }): HealthRow[] {
  const labs = labsByNutrient(o.labs, o.today);
  return rows.map((r) => {
    const lab = labs[r.nutrient], context = contextLine(r.nutrient, o.context, o.today);
    return {
      ...r, ...(context ? { context } : {}),
      ...(lab ? { lab } : {}),
      ...(lab?.fresh ? { verdict: 'measured' as const, foodVerdict: r.verdict } : {}),
      ...(lab && !lab.fresh ? { retest: true } : {}),
    };
  });
}
