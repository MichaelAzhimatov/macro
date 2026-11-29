// 0.2 storage-sync — erase everything macro keeps on this phone (every `macro.` key, kept copies and journal included)
import { listKeys } from './io';
import type { Backend } from './store';

/** Removes every key that starts with `macro.` (data, kept-aside copies, journal, plan, sync url and key). Other apps' keys stay. Returns how many were removed. */
export function eraseAll(backend: Backend): number {
  const keys = listKeys(backend).filter((k) => k.startsWith('macro.'));
  for (const k of keys) backend.removeItem(k);
  return keys.length;
}
