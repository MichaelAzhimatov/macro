// 6.7 my-foods — changing the basis (per 100 g / per item) or the grams in one item without silently changing what a food means
import { clean, NUMS, PLAIN, type FormValues } from './form-logic';

const grams = (text: string): number | null => (PLAIN.test(text.trim()) && Number(text) > 0 ? Number(text) : null);
const scale = (v: FormValues, k: number): FormValues => {
  const out = { ...v };
  for (const m of NUMS) if (PLAIN.test(v[m].trim())) out[m] = clean(Number(v[m]) * k);   // blank or odd text is left for toFood to judge
  return out;
};

/** Switch the label basis: the typed numbers are converted with the grams in one item (116 per 100 g and 200 g per item is 232 per item), or the switch is refused. */
export function switchBasis(v: FormValues, to: 'g' | 'unit'): { values: FormValues; notice: string } | { error: string } {
  if (to === v.per) return { values: v, notice: '' };
  const g = grams(v.unitG);
  if (!g) return { error: 'Enter grams in one item to switch.' };
  return to === 'unit'
    ? { values: { ...scale(v, g / 100), per: 'unit', base: undefined }, notice: `Numbers converted to per item (${g} g).` }
    : { values: { ...scale(v, 100 / g), per: 'g', base: undefined }, notice: `Numbers converted to per 100 g (${g} g per item).` };
}

/** The user changed the grams in one item. A USDA food's numbers came per gram, so they follow the grams; label and measured numbers are per item as printed and stay.
 *  Always computed from the base (the numbers and grams the form had before the first change), never keystroke by keystroke: clearing the field and typing "100"
 *  passes through 1, 10 and 100 and lands on exactly base x 100 / base grams. Blank or invalid grams show the base numbers again. */
export function setUnitG(v: FormValues, text: string): { values: FormValues; notice: string } {
  const now = grams(text);
  const next = { ...v, unitG: text };
  if (v.per !== 'unit') return { values: next, notice: '' };
  if (v.source !== 'usda') return { values: next, notice: now && grams(v.unitG) !== now ? unitGHint(v) : '' };
  const base = v.base ?? (grams(v.unitG) ? { grams: grams(v.unitG)!, nums: Object.fromEntries(NUMS.map((m) => [m, v[m]])) } : undefined);
  if (!base) return { values: next, notice: '' };
  const shown = { ...next, base };
  for (const m of NUMS) {
    const n = base.nums[m] ?? '';
    shown[m] = now && PLAIN.test(n.trim()) ? clean((Number(n) * now) / base.grams) : n;
  }
  return { values: shown, notice: now && now !== base.grams ? `Numbers rescaled to ${now} g per item.` : '' };
}

/** Under the grams field, for a per-item food: what the grams do. */
export const unitGHint = (v: FormValues): string =>
  v.per !== 'unit' ? '' : v.source === 'usda' ? 'The USDA numbers are per gram: they rescale with the grams.' : 'Numbers are per item as on the label, not rescaled.';
