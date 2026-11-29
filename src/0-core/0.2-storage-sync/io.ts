// 0.2 storage-sync — reading and writing validated blobs on a key-value backend, and remembering damage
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
  /^macro\.v1\.days(\.|$)|^macro\.v1\.day\.|^macro\.v2\./.test(key) ? 'days' : /^macro\.v1\.foods(\.|$)/.test(key) ? 'foods' : /^macro\.v1\.targets(\.|$)/.test(key) ? 'targets' : null;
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
export function makeIo(backend: Backend, onAside: (key: string) => void = () => {}, onDamage: (kind: Kind) => void = () => {}) {
  const problems = new Map<string, string[]>();
  const readJson = <T>(key: string, empty: T): T => { try { return JSON.parse(backend.getItem(key) ?? 'null') ?? empty; } catch { return empty; } };
  const ack = () => readJson<{ seen: Record<string, string>; copies: string[] }>(ACK, { seen: {}, copies: [] });
  const here = new Set<Kind>();   // flagged in this session even if storage is too full to write the flag down
  const flag = (kind: Kind | null) => {
    if (!kind) return;
    here.add(kind);
    try {
      const now = readJson<Kind[]>(DAMAGE, []);
      if (!now.includes(kind)) backend.setItem(DAMAGE, JSON.stringify([...now, kind]));
    } catch { /* storage full: the in-memory flag still holds */ }
  };
  /** The owner acknowledged exactly this text: the kept copy named in the acknowledgement is identical to it, character for character. */
  const acked = (key: string, raw: string) => { const c = ack().seen[key]; return !!c && backend.getItem(c) === raw; };
  /** A blob that read with errors is damage, unless the owner already acknowledged this exact text. */
  const reported = new Map<string, string>();   // the damaged text last seen per blob, so the same damage is reported once per session
  const noteErrors = (key: string, raw: string, errors: string[]) => {
    problems.set(key, errors.map((e) => `${key}: ${e}`));
    if (!errors.length || acked(key, raw)) return;
    flag(kindOf(key));
    const kind = kindOf(key);
    if (kind && reported.get(key) !== raw) { reported.set(key, raw); try { onDamage(kind); } catch { /* best effort */ } }
  };
  /** Keep a copy of a blob about to be overwritten. Damage the owner already acknowledged stays acknowledged; anything else is flagged. */
  const aside = (key: string) => {
    onAside(key);
    const raw = backend.getItem(key), copy = copyAside(backend, key), a = ack();
    if (raw !== null && copy && acked(key, raw)) backend.setItem(ACK, JSON.stringify({ ...a, copies: [...new Set([...a.copies, copy])] }));
    else flag(kindOf(key));
  };
  return {
    problems, aside, flag,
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
      reported.delete(key);   // written again: the same tear later is new damage
      const a = ack();   // the blob is good again: an identical tear later is new damage, not the one already acknowledged
      if (a.seen[key]) { delete a.seen[key]; backend.setItem(ACK, JSON.stringify(a)); }
    },
    /** Kept copies nobody has acknowledged are damage too, even in a new session that has not loaded anything yet. */
    lasting: () => listKeys(backend).filter((k) => isCopy(k) && !ack().copies.includes(k)),
    damaged: (): Kind[] => {
      const copies = listKeys(backend).filter((k) => isCopy(k) && !ack().copies.includes(k)).map((k) => kindOf(k));
      return (['days', 'foods', 'targets'] as Kind[]).filter((k) => here.has(k) || readJson<Kind[]>(DAMAGE, []).includes(k) || copies.includes(k));
    },
    acknowledge(unreadable: () => [string, string][]) {
      const seen = { ...ack().seen };
      const bad = unreadable();
      for (const [key] of bad) { const copy = copyAside(backend, key); if (copy) seen[key] = copy; }   // the kept copy is the record of what was acknowledged
      for (const kind of new Set(bad.map(([key]) => kindOf(key)))) if (kind) { try { onDamage(kind); } catch { /* best effort */ } }   // what was lost has to come back from the server
      backend.setItem(ACK, JSON.stringify({ seen, copies: listKeys(backend).filter(isCopy) }));
      backend.setItem(DAMAGE, '[]');
      here.clear();
    },
  };
}
export type Io = ReturnType<typeof makeIo>;
