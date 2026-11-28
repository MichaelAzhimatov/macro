// 0.3 import-export — reads an older single-file food table (const G / U / STD) without eval
import { toJson } from './legacy';
import { ZERO } from '../0.1-data-model';
import type { Food, Composite, Provenance } from '../0.1-data-model';

interface Entry { key: string; value: string; comment: string }
const MACROS = Object.keys(ZERO) as (keyof typeof ZERO)[];

/** One pass over `const NAME = { ... }`: entries with their attached comment, or null when the table never closes. */
function readTable(js: string, name: string): Entry[] | null | undefined {
  const m = new RegExp(`^[ \\t]*const\\s+${name}\\s*=\\s*\\{`, "m").exec(js);
  if (!m) return undefined;
  const out: Entry[] = [];
  let cur = '', comment = '', depth = 0, fresh = false; // fresh: no newline since the last entry ended
  const end = () => { if (cur.trim()) out.push(split(cur, comment)); cur = ''; comment = ''; };
  const attach = (text: string) => {
    if (cur.trim()) comment += text;
    else if (out.length && (fresh || !out[out.length - 1]!.comment)) out[out.length - 1]!.comment += text;
  };
  for (let i = m.index + m[0].length; i < js.length; i++) {
    const c = js[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < js.length && js[j] !== c) j += js[j] === '\\' ? 2 : 1;
      cur += js.slice(i, j + 1); i = j;
    } else if (c === '/' && (js[i + 1] === '/' || js[i + 1] === '*')) {
      const stop = js[i + 1] === '/' ? js.indexOf('\n', i) : js.indexOf('*/', i + 2) + 1;
      const to = stop <= 0 ? js.length : stop;
      attach(js.slice(i, to)); i = js[i + 1] === '/' ? to - 1 : to;
    } else if (depth === 0 && c === '}') { end(); return out; }
    else if (depth === 0 && c === ',') { end(); fresh = true; }
    else {
      if (c === '\n') fresh = false;
      if ('[{('.includes(c)) depth++; else if (']})'.includes(c)) depth = Math.max(0, depth - 1);
      cur += c;
    }
  }
  return null;
}

/** Split "'key': value" at the first colon after the key's closing quote. */
function split(text: string, comment: string): Entry {
  const t = text.trim();
  const q = t[0] === '"' || t[0] === "'" ? t.indexOf(t[0], 1) : -1;
  const colon = t.indexOf(':', q + 1);
  return { key: q > 0 ? t.slice(1, q) : t.slice(0, colon), value: t.slice(colon + 1), comment };
}

/** Whole words only; a negated "not label" / "not measured" does not count. */
const source = (c: string): Provenance => {
  const t = c.replace(/\b(not|no|non)\s+(label|measured)\b/gi, '');
  return /\blabel\b/i.test(t) ? 'label' : /\bmeasured\b/i.test(t) ? 'measured' : 'reference';
};

function parse(value: string): unknown {
  return JSON.parse(toJson(value));
}

export function importLegacyFoods(js: string): { foods: Food[]; composites: Composite[]; errors: string[] } {
  const errors: string[] = [];
  const tables = { G: readTable(js, 'G'), U: readTable(js, 'U'), STD: readTable(js, 'STD') };
  if (Object.values(tables).every((t) => t === undefined)) errors.push('no G, U or STD table found');
  for (const [n, t] of Object.entries(tables)) if (t === null) errors.push(`table ${n} is never closed`);
  const foods = new Map<string, Food>();
  const comps = new Map<string, Composite>();
  const put = <T>(map: Map<string, T>, key: string, item: T, what: string) => {
    if (map.has(key)) errors.push(`${key}: ${what}`);
    map.set(key, item);
  };
  for (const per of ['G', 'U'] as const) {
    for (const e of tables[per] ?? []) {
      const key = e.key.trim().toLowerCase();
      try {
        if (!key) throw new Error('empty key');
        const v = parse(e.value);
        if (!Array.isArray(v) || v.length !== 6 || !v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) throw new Error('needs six non-negative numbers');
        const macros = Object.fromEntries(MACROS.map((k, i) => [k, v[i]])) as unknown as Food['macros'];
        put(foods, key, { key, per: per === 'G' ? 'g' : 'unit', macros, source: source(e.comment) },
          per === 'U' && foods.get(key)?.per === 'g' ? 'in both G and U, per-unit kept' : 'repeated, later kept');
      } catch (x) { errors.push(`${key}: ${(x as Error).message}`); }
    }
  }
  for (const e of tables.STD ?? []) {
    const key = e.key.trim().toLowerCase();
    try {
      if (!key) throw new Error('empty key');
      if (foods.has(key)) throw new Error('is also a food key, composite dropped');
      const v = parse(e.value);
      if (typeof v !== 'string' || !v.trim()) throw new Error('needs non-empty text');
      put(comps, key, { key, expands: v }, 'repeated, later kept');
    } catch (x) { errors.push(`${key}: ${(x as Error).message}`); }
  }
  return { foods: [...foods.values()], composites: [...comps.values()], errors };
}
