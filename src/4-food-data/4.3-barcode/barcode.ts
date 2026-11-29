// 4.3 barcode — reading a barcode number: EAN-13, UPC-A and EAN-8, with the check digit
export type BarcodeFormat = 'ean13' | 'upca' | 'ean8';
export type Barcode = { ok: true; code: string; format: BarcodeFormat } | { ok: false; reason: string };

const FORMAT: Record<number, BarcodeFormat> = { 13: 'ean13', 12: 'upca', 8: 'ean8' };

/** The check digit that makes `body` a valid code: weights 3, 1, 3, … from the right. */
const checkDigit = (body: string) => (10 - ([...body].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0) % 10)) % 10;

/** What was typed or scanned, as a checked code; spaces and hyphens are ignored. */
export function normalizeBarcode(text: string): Barcode {
  const code = text.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(code)) return { ok: false, reason: 'A barcode is digits only.' };
  const format = FORMAT[code.length];
  if (!format) return { ok: false, reason: 'A barcode has 8, 12 or 13 digits.' };
  if (checkDigit(code.slice(0, -1)) !== Number(code.slice(-1))) return { ok: false, reason: "The last digit doesn't match: check the number." };
  return { ok: true, code, format };
}

/** The forms a database may hold the same product under (a UPC-A also as EAN-13 with a leading 0, and as a 14-digit GTIN). */
export function variants(code: string): string[] {
  return [...new Set([code, code.padStart(13, '0'), code.padStart(14, '0'), code.padStart(12, '0')])].filter((c) => c.length >= 8 && c.length <= 14 && (code.length === 8 ? c === code : true));
}
