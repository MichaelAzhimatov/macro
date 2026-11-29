// 0.2 storage-sync — public door
export type { Store, Backend, FoodsRecord } from './store';
export { canon, normKey } from './merge';
export { stampFoods } from './stamp';
export { rowsOfOldDay } from './migrate-rows';
export { validateRow } from './rows-validate';
export { TABLES, DAY_TABLES, OWNED_TABLES, OWNED_DATE, isOwned, pickRow, mergeRows, stampRow, tombstone, isRow, type Row, type Table, type DayTable, type OwnedTable } from './rows';
export { rowsOfDay, dayOfRows, diffDay, emptyRows, type Rows } from './day-view';
export { memoryBackend } from './store';
export { localStore } from './local-store';
export { itemsOfRows, rowsOfItems } from './row-lists';
export { eraseAll } from './erase';
export { daysReader, foodsReader, targetsReader, listReader } from './readers';
