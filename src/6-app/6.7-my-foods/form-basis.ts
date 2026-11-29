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
    ? { values: { ...scale(v, g / 100), per: 'unit' }, notice: `Numbers converted to per item (${g} g).` }
    : { values: { ...scale(v, 100 / g), per: 'g' }, notice: `Numbers converted to per 100 g (${g} g per item).` };
}

/** The user changed the grams in one item. A USDA food's numbers came per gram, so they rescale with it; label and measured numbers are per item as printed and stay. */
export function setUnitG(v: FormValues, text: string): { values: FormValues; notice: string } {
  const was = grams(v.unitG), now = grams(text);
  const next = { ...v, unitG: text };
  if (v.per !== 'unit' || !was || !now || was === now) return { values: next, notice: '' };
  return v.source === 'usda'
    ? { values: scale(next, now / was), notice: `Numbers rescaled to ${now} g per item.` }
    : { values: next, notice: unitGHint(v) };
}

/** Under the grams field, for a per-item food: what the grams do. */
export const unitGHint = (v: FormValues): string =>
  v.per !== 'unit' ? '' : v.source === 'usda' ? 'The USDA numbers are per gram: they rescale with the grams.' : 'Numbers are per item as on the label, not rescaled.';
