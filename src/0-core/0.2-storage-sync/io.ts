// 0.2 storage-sync — reading and writing validated blobs on a key-value backend, and remembering damage
import { hash } from '../0.3-import-export';
import type { Backend } from './store';
import type { Reader } from './readers';

export const KEY = { days: 'macro.v1.days', day: 'macro.v1.day.', foods: 'macro.v1.foods', targets: 'macro.v1.targets' };
export type Kind = 'days' | 'foods' | 'targets';
const DAMAGE = 'macro.v1.damage', ACK = 'macro.v1.ack';

type Web = { length: number; key(i: number): string | null };
/** Every key on the backend (localStorage is read through `length` and `key(i)`). */
export function listKeys(b: Backend): string[] {
  if (b.keys) return b.keys();
  const w = b as unknown as Partial<Web>;
  return typeof w.length === 'number' && w.key ? Array.from({ length: w.length }, (_, i) => w.key!(i) ?? '') : [];
}
export const kindOf = (key: string): Kind | null =>
  /^macro\.v1\.days(\.|$)|^macro\.v1\.day\./.test(key) ? 'days' : /^macro\.v1\.foods(\.|$)/.test(key) ? 'foods' : /^macro\.v1\.targets(\.|$)/.test(key) ? 'targets' : null;
const isCopy = (k: string) => /\.corrupt\.\d+$/.test(k);

/** Copy what is stored at `key` to `<key>.corrupt.<n>`, unless an identical copy is already there. Returns the copy's key. */
export function copyAside(backend: Backend, key: string): string | null {
  const old = backend.getItem(key);
  if (old === null) return null;
  let n = 0;
  for (let c = backend.getItem(`${key}.corrupt.${n}`); c !== null; c = backend.getItem(`${key}.corrupt.${++n}`)) {
    if (c === old) return `${key}.corrupt.${n}`;
  }
  backend.setItem(`${key}.corrupt.${n}`, old);
  return `${key}.corrupt.${n}`;
}

/** `onAside(key)` runs whenever a damaged blob is about to be replaced, so the store can forget what it knew of the server's copy. */
export function makeIo(backend: Backend, onAside: (key: string) => void = () => {}) {
  const problems = new Map<string, string[]>();
  const readJson = <T>(key: string, empty: T): T => { try { return JSON.parse(backend.getItem(key) ?? 'null') ?? empty; } catch { return empty; } };
  const ack = () => readJson<{ seen: Record<string, string>; copies: string[] }>(ACK, { seen: {}, copies: [] });
  const flag = (kind: Kind | null) => {
    const now = readJson<Kind[]>(DAMAGE, []);
    if (kind && !now.includes(kind)) backend.setItem(DAMAGE, JSON.stringify([...now, kind]));
  };
  /** A blob that read with errors is damage, unless the owner already acknowledged this exact text. */
  const noteErrors = (key: string, raw: string, errors: string[]) => {
    problems.set(key, errors.map((e) => `${key}: ${e}`));
    if (errors.length && ack().seen[key] !== hash(raw)) flag(kindOf(key));
  };
  /** Keep a copy of a blob about to be overwritten. Damage the owner already acknowledged stays acknowledged; anything else is flagged. */
  const aside = (key: string) => {
    onAside(key);
    const raw = backend.getItem(key), copy = copyAside(backend, key), a = ack();
    if (raw !== null && copy && a.seen[key] === hash(raw)) backend.setItem(ACK, JSON.stringify({ ...a, copies: [...new Set([...a.copies, copy])] }));
    else flag(kindOf(key));
  };
  return {
    problems, aside,
    load<T>(key: string, read: Reader<T>, empty: T): T {
      const raw = backend.getItem(key);
      if (raw === null) return empty;
      const r = read(raw);
      noteErrors(key, raw, r.errors);
      return r.value;
    },
    /** Overwrite `key`, first copying whatever is stored now aside if it is not fully readable. */
    save(key: string, read: Reader<unknown>, text: string) {
      const old = backend.getItem(key);
      if (old !== null && read(old).errors.length > 0) aside(key);
      backend.setItem(key, text);
    },
    /** Kept copies nobody has acknowledged are damage too, even in a new session that has not loaded anything yet. */
    lasting: () => listKeys(backend).filter((k) => isCopy(k) && !ack().copies.includes(k)),
    damaged: (): Kind[] => {
      const copies = listKeys(backend).filter((k) => isCopy(k) && !ack().copies.includes(k)).map((k) => kindOf(k));
      return (['days', 'foods', 'targets'] as Kind[]).filter((k) => readJson<Kind[]>(DAMAGE, []).includes(k) || copies.includes(k));
    },
    acknowledge(unreadable: () => [string, string][]) {
      const seen = { ...ack().seen };
      for (const [key, raw] of unreadable()) seen[key] = hash(raw);
      backend.setItem(ACK, JSON.stringify({ seen, copies: listKeys(backend).filter(isCopy) }));
      backend.setItem(DAMAGE, '[]');
    },
  };
}
export type Io = ReturnType<typeof makeIo>;
