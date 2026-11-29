// 1.8 nutrient-gaps — a short line where more than food matters (sun for vitamin D, diet type for B12). Data, not branching. No doses.
import type { MicroKey } from '../../0-core/0.1-data-model/index';

/** Latitude and diet type, as the user sets them in Health. Both optional. */
export interface HealthContext { latitude?: number; vegan?: boolean }

const WINTER_NORTH = [10, 11, 12, 1, 2, 3];
const WINTER_SOUTH = [4, 5, 6, 7, 8, 9];

export const CONTEXT: { nutrient: MicroKey; line: (c: HealthContext, month: number) => string | null }[] = [
  {
    nutrient: 'vitD',
    line: (c, month) => {
      if (c.latitude === undefined) return 'Vitamin D also comes from sunlight; in winter at higher latitudes food rarely covers it.';   // unknown: a gentle line, always
      const winter = (c.latitude >= 0 ? WINTER_NORTH : WINTER_SOUTH).includes(month);
      return Math.abs(c.latitude) > 37 && winter ? 'Winter at your latitude: the skin makes little vitamin D; food rarely covers it.' : null;
    },
  },
  {
    nutrient: 'b12',
    line: (c) => (c.vegan ? 'B12 comes almost only from animal foods and fortified foods; ask your doctor or a dietitian whether you need a reliable source.' : null),
  },
];

/** The context line for a nutrient on `today` (an ISO date), or null. */
export const contextLine = (nutrient: MicroKey, c: HealthContext, today: string): string | null =>
  CONTEXT.find((x) => x.nutrient === nutrient)?.line(c, +today.slice(5, 7)) ?? null;
