// 4.3 barcode — public door
export { normalizeBarcode, variants } from './barcode';
export type { Barcode, BarcodeFormat } from './barcode';
export { lookupBarcode } from './lookup';
export type { Deps, Found } from './lookup';
export { startScan, canScan, browserEnv } from './scanner';
export type { Scan, ScanEnv } from './scanner';
