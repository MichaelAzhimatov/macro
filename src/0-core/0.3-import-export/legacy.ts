// 0.3 import-export — extracts the legacy SEED array and converts it to JSON without eval
import { normalizeAll } from './normalize';
import type { Day } from '../0.1-data-model';

const IDENT = /[A-Za-z0-9_$]/;

/** Slice from the first `[` after `const SEED =` to its matching `]`, ignoring brackets in strings. */
function extractSeed(html: string): string | null {
  const m = /const\s+SEED\s*=\s*\[/.exec(html);
  if (!m) return null;
  const start = m.index + m[0].length - 1;
  let depth = 0;
  let str = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return html.slice(start, i + 1);
  }
  return null;
}

/** Tolerant JS-literal to JSON: quote bare keys, drop trailing commas, holes become null. */
export function toJson(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    const after = (from: number) => src.slice(from).trimStart()[0];
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1;
    } else if (IDENT.test(c)) {
      let j = i;
      while (j < src.length && IDENT.test(src[j]!)) j++;
      out += after(j) === ':' && !/^[0-9]/.test(c) ? `"${src.slice(i, j)}"` : src.slice(i, j);
      i = j;
    } else if (c === ',') {
      const last = out.trimEnd().slice(-1);
      if (after(i + 1) === ']' || after(i + 1) === '}') { /* trailing comma */ }
      else out += last === ',' || last === '[' ? 'null,' : ',';
      i++;
    } else { out += c; i++; }
  }
  return out;
}

export function importLegacyLog(html: string): { days: Day[]; errors: string[] } {
  const seed = extractSeed(html);
  if (!seed) return { days: [], errors: ['no SEED array found'] };
  try {
    return normalizeAll(JSON.parse(toJson(seed)));
  } catch (e) {
    return { days: [], errors: [`SEED could not be read: ${(e as Error).message}`] };
  }
}
