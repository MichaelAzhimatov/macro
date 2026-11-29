// 4.3 barcode — where a barcode comes from, in order: the user's own foods, USDA branded, Open Food Facts. A step that is offline or errors falls through to the next.
import type { Food } from '../../0-core/0.1-data-model';
import type { UsdaClient, UsdaRow } from '../4.1-usda/4.1.2-client';
import type { OffDraft, OffResult } from '../4.2-open-food-facts';
import { normalizeBarcode, variants } from './barcode';

export interface Deps { myFoods: Food[]; usda?: Pick<UsdaClient, 'byBarcode'>; off?: (code: string) => Promise<OffResult> }
export type Found =
  | { source: 'mine'; food: Food }
  | { source: 'usda'; row: UsdaRow }
  | { source: 'off'; draft: OffDraft }
  | { source: 'invalid' | 'none'; message: string };

export async function lookupBarcode(raw: string, { myFoods, usda, off }: Deps): Promise<Found> {
  const n = normalizeBarcode(raw);
  if (!n.ok) return { source: 'invalid', message: n.reason };
  const forms = variants(n.code);
  const mine = myFoods.find((f) => f.barcode && forms.includes(f.barcode));
  if (mine) return { source: 'mine', food: mine };
  let tried = 0, offline = 0;
  if (usda) {
    for (const form of forms.filter((c) => c.length >= 6)) {
      const r = await usda.byBarcode(form);
      if (r.ok) return { source: 'usda', row: r.value };
      if (r.status === 'offline') { offline++; tried++; break; }   // no point asking again in another form
      if (r.status !== 'not-found' && r.status !== 'bad-input') { tried++; break; }
    }
  }
  if (off) {
    const r = await off(n.format === 'upca' ? n.code.padStart(13, '0') : n.code);
    if (r.ok) return { source: 'off', draft: r.draft };
    tried++;
    if (r.status === 'offline') offline++;
  }
  return tried > 0 && offline === tried
    ? { source: 'none', message: "Couldn't reach the food databases. Check your connection, or add the food by hand." }
    : { source: 'none', message: 'Not found in your foods, USDA or Open Food Facts. You can add it by hand.' };
}
