// 0.2 storage-sync — public door
export type { Store, Backend, FoodsRecord } from './store';
export { canon, normKey } from './merge';
export { stampDay, stampFoods } from './stamp';
export { memoryBackend } from './store';
export { localStore } from './local-store';
export { eraseAll } from './erase';
export { daysReader, foodsReader, targetsReader, listReader } from './readers';
