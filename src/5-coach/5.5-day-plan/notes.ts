// 5.5 day-plan — what the planned foods add in vitamins and minerals, from measured values only (never guessed)
import { MICRO_KEYS, type Food, type MicroKey } from '../../0-core/0.1-data-model';
import { DRI, MICROS, reference, type Sex } from '../../4-food-data/4.5-nutrients';

export interface NoteProfile { sex: Sex; ageYears: number }
const PLAIN_MAX = 4;

/** Totals per nutrient from the food's own micros (same basis as its macros); a `ref` estimate or a missing key adds nothing. */
function sources(items: { food: Food; qty: number }[]) {
  const out = new Map<MicroKey, { total: number; top: string; topAmount: number }>();
  for (const { food, qty } of items) {
    for (const k of MICRO_KEYS) {
      const v = food.micros?.[k];
      if (v === undefined || !(v * qty > 0)) continue;
      const s = out.get(k) ?? { total: 0, top: food.key, topAmount: 0 };
      s.total += v * qty;
      if (v * qty > s.topAmount) { s.top = food.key; s.topAmount = v * qty; }
      out.set(k, s);
    }
  }
  return out;
}

/** With a profile: each nutrient reaching 20 % of the reference. Without: the top source of up to 4. Sodium (no gap to fill) is never praised. */
export function nutrientNotes(items: { food: Food; qty: number }[], profile?: NoteProfile): string[] {
  const label = (k: MicroKey) => { const l = MICROS[k].label; return l.startsWith('Vitamin') ? `vitamin${l.slice(7)}` : l.toLowerCase(); };   // "vitamin C", "iron"
  const found = [...sources(items)].filter(([k]) => DRI[k].lowMatters);
  if (!profile) return found.slice(0, PLAIN_MAX).map(([k, s]) => `Adds ${label(k)}, mostly from ${s.top}.`);
  return found.flatMap(([k, s]) => {
    const ref = reference(k, profile.sex, profile.ageYears);
    const pct = ref && ref.value > 0 ? Math.round((100 * s.total) / ref.value) : 0;
    return pct >= 20 ? [`Adds ${pct} % of your ${label(k)}, mostly from ${s.top}.`] : [];
  });
}
