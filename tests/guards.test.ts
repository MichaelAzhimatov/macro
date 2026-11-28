// 0.0 guards — project-wide rules from CLAUDE.md, enforced by tests
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = 'src';
const DESIGN = join(SRC, '6-app', '6.0-design');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const code = files(SRC).filter((f) => /\.(ts|tsx|css)$/.test(f));
const blockOf = (f: string) => relative(SRC, f).split(sep).slice(0, 2).join('/');

const num = (folder?: string) => /^(\d+(?:\.\d+)*)-/.exec(folder ?? '')?.[1];

/** May a file in another block import this path (segments below src)? Block index, test fixtures, or a sub-block's own index. */
export function isDoor(target: string[], fromTest: boolean): boolean {
  if (target[2] === 'index') return true;
  if (target[2] === 'fixtures' && fromTest) return true;
  const parent = num(target[1]);
  const child = num(target[2]);   // a sub-block is numbered under its parent: 4.1-usda / 4.1.2-client
  return !!parent && !!child && child.startsWith(`${parent}.`) && (target[3] === 'index' || target[3] === undefined);   // `…/4.1.2-client` resolves to its index
}

describe('guards', () => {
  it('lets a sub-block be a door only under its own parent', () => {
    expect(isDoor(['4-food-data', '4.1-usda', '4.1.2-client', 'index'], false)).toBe(true);
    expect(isDoor(['4-food-data', '4.1-usda', '4.2.1-other', 'index'], false)).toBe(false);   // not numbered under 4.1
    expect(isDoor(['4-food-data', '4.1-usda', '4.1.2-client'], false)).toBe(true);             // the folder import resolves to its index
    expect(isDoor(['4-food-data', '4.1-usda', '4.2.1-other'], false)).toBe(false);
    expect(isDoor(['4-food-data', '4.1-usda', '4.1.2-client', 'client'], false)).toBe(false);  // but not a file inside it
    expect(isDoor(['4-food-data', '4.1-usda', 'search'], false)).toBe(false);
    expect(isDoor(['4-food-data', '4.1-usda', 'fixtures', 'x'], false)).toBe(false);
    expect(isDoor(['4-food-data', '4.1-usda', 'fixtures', 'x'], true)).toBe(true);
    expect(isDoor(['4-food-data', '4.1-usda', 'index'], false)).toBe(true);
  });

  it('keeps colours and fonts inside 6.0 design', () => {
    const bad = code
      .filter((f) => !f.startsWith(DESIGN) && !f.endsWith('.test.ts'))
      .filter((f) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|font-family/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('imports other blocks only through their index (tests may also use fixtures)', () => {
    const bad: string[] = [];
    for (const f of code.filter((x) => /\.tsx?$/.test(x))) {
      for (const [, path] of readFileSync(f, 'utf8').matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const target = relative(SRC, join(f, '..', path!)).split(sep);
        const sameBlock = target.slice(0, 2).join('/') === blockOf(f);
        if (!sameBlock && target.length > 2 && !isDoor(target, f.endsWith('.test.ts'))) bad.push(`${f} -> ${path}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps files under 200 lines', () => {
    const long = code.filter((f) => readFileSync(f, 'utf8').split('\n').length > 200);
    expect(long).toEqual([]);
  });

  it('starts every source file with its block number', () => {
    const bad = code
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => !/^\/\/ \d+(\.\d+)+ /.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
