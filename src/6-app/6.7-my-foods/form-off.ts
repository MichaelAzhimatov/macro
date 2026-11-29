// 6.7 my-foods — an Open Food Facts product (or a barcode lookup result) as an add-food form to check and save; nothing is saved by itself
import type { Micros } from '../../0-core/0.1-data-model';
import type { OffDraft } from '../../4-food-data/4.2-open-food-facts';
import type { Found } from '../../4-food-data/4.3-barcode';
import type { Food } from '../../0-core/0.1-data-model';
import { blankForm, clean, fromUsda, NUMS, type UsdaDraft } from './form-logic';

const six = (x: number) => Number(x.toPrecision(6));

/** Per 100 g numbers into the form; what Open Food Facts did not report stays blank and is named in `missing`. Source is 'label' and the note says to check it. */
export function fromOff(d: OffDraft): UsdaDraft {
  const values = { ...blankForm((d.name || d.brand || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80)), source: 'label' as const, unitG: d.serving_g ? String(d.serving_g) : '' };
  const missing: string[] = [];
  for (const m of NUMS) { const x = d.per100[m]; if (x === null) missing.push(m); else values[m] = clean(x); }
  const micros: Micros = Object.fromEntries(Object.entries(d.micros).map(([k, v]) => [k, six(v! / 100)]));   // per gram, like the USDA ones
  return {
    values, missing, banner: `${d.note}. Per 100 g.${d.brand ? ` Brand: ${d.brand}.` : ''}`,
    origin: { barcode: d.code, missing, from: 'Open Food Facts', note: d.note, ...(Object.keys(micros).length ? { micros } : {}) },
  };
}

/** What the screen does with a lookup result: open your own food, start a prefilled form, or say why not. */
export function resolveFound(f: Found): { edit: Food } | { draft: UsdaDraft } | { message: string } {
  if (f.source === 'mine') return { edit: f.food };
  if (f.source === 'usda') return { draft: fromUsda(f.row) };
  if (f.source === 'off') return { draft: fromOff(f.draft) };
  return { message: f.message };
}
