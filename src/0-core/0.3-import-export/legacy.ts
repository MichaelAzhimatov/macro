// 0.3 import-export — splits the legacy SEED array into records and converts each to JSON without eval
import { normalizeDay } from './normalize';
import type { Day } from '../0.1-data-model';

const IDENT = /[A-Za-z0-9_$]/;
const OPEN = '[{(';
const CLOSE = ']})';

/** A top-level `]` ends the SEED array only when `;`, a closing script tag or the end of the text follows. */
const isSeedEnd = (html: string, i: number) => /^\s*(;|<\/script|$)/i.test(html.slice(i + 1, i + 40));

/** Top-level elements of the array after `const SEED = [`, comments stripped. Quote- and comment-aware, one pass. */
export function splitSeed(html: string): string[] | null {
  const m = /const\s+SEED\s*=\s*\[/.exec(html);
  if (!m) return null;
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (let i = m.index + m[0].length; i < html.length; i++) {
    const c = html[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < html.length && html[j] !== c) j += html[j] === '\\' ? 2 : 1;
      cur += html.slice(i, j + 1); i = j;
    } else if (c === '/' && html[i + 1] === '/') {
      while (i < html.length && html[i] !== '\n') i++;
    } else if (c === '/' && html[i + 1] === '*') {
      const end = html.indexOf('*/', i + 2);
      i = end < 0 ? html.length : end + 1; cur += ' ';
    } else if (depth === 0 && (c === ',' || (c === ']' && isSeedEnd(html, i)))) {
      if (cur.trim()) out.push(cur);
      cur = '';
      if (c === ']') return out;
    } else {
      if (OPEN.includes(c)) depth++;
      else if (CLOSE.includes(c)) depth = Math.max(0, depth - 1); // a stray closer stays in the text and fails that record's parse
      cur += c;
    }
  }
  return null; // never closed
}

/** Tolerant JS-literal to JSON in one linear pass: quote bare keys and single-quoted strings,
 *  drop trailing commas, holes and `undefined` become null. */
export function toJson(src: string): string {
  const out: string[] = [];
  let last = '';
  const put = (s: string) => { out.push(s); last = s[s.length - 1]!; };
  const peek = (from: number) => { while (/\s/.test(src[from] ?? '')) from++; return src[from]; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = '"';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') { s += src[j + 1] === "'" ? "'" : src.slice(j, j + 2); j += 2; continue; }
        s += src[j] === '"' ? '\\"' : src[j]; j++;
      }
      put(s + '"'); i = j;
    } else if (IDENT.test(c)) {
      let j = i;
      while (j < src.length && IDENT.test(src[j]!)) j++;
      const w = src.slice(i, j);
      put(peek(j) === ':' && !/^[0-9]/.test(w) ? `"${w}"` : w === 'undefined' ? 'null' : w);
      i = j - 1;
    } else if (c === ',') {
      const hole = last === ',' || last === '[';
      const trailing = peek(i + 1) === ']' || peek(i + 1) === '}';
      if (hole) put('null');
      if (!trailing) put(',');
    } else if (!/\s/.test(c)) put(c);
  }
  return out.join('');
}

export function importLegacyLog(html: string): { days: Day[]; errors: string[] } {
  const rows = splitSeed(html);
  if (!rows) return { days: [], errors: ['no complete SEED array found'] };
  const days: Day[] = [];
  const errors: string[] = [];
  rows.forEach((src, i) => {
    const label = /date\s*:\s*["'](\d{4}-\d{2}-\d{2})["']/.exec(src)?.[1] ?? `record #${i + 1}`;
    try { days.push(normalizeDay(JSON.parse(toJson(src)), (w) => errors.push(w))); }
    catch (e) { errors.push(`${label}: ${(e as Error).message}`); }
  });
  return { days, errors };
}
