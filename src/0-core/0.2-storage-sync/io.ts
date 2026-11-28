// 0.2 storage-sync — reading and writing validated blobs on a key-value backend
import type { Backend } from './store';
import type { Reader } from './readers';

export const KEY = { days: 'macro.v1.days', foods: 'macro.v1.foods', targets: 'macro.v1.targets' };

/** Copy what is stored at `key` to `<key>.corrupt.<n>`, unless an identical copy is already there. */
export function copyAside(backend: Backend, key: string) {
  const old = backend.getItem(key);
  if (old === null) return;
  let n = 0;
  for (let c = backend.getItem(`${key}.corrupt.${n}`); c !== null; c = backend.getItem(`${key}.corrupt.${++n}`)) {
    if (c === old) return;
  }
  backend.setItem(`${key}.corrupt.${n}`, old);
}

export function makeIo(backend: Backend) {
  const problems = new Map<string, string[]>();
  return {
    problems,
    load<T>(key: string, read: Reader<T>, empty: T): T {
      const raw = backend.getItem(key);
      if (raw === null) return empty;
      const r = read(raw);
      problems.set(key, r.errors.map((e) => `${key}: ${e}`));
      return r.value;
    },
    /** Overwrite `key`, first copying whatever is stored now aside if it is not fully readable. */
    save(key: string, read: Reader<unknown>, text: string) {
      const old = backend.getItem(key);
      if (old !== null && read(old).errors.length > 0) copyAside(backend, key);
      backend.setItem(key, text);
    },
  };
}
export type Io = ReturnType<typeof makeIo>;
