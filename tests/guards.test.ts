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

describe('guards', () => {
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
        const door = target[2] === 'index' || (target[2] === 'fixtures' && f.endsWith('.test.ts'));
        if (!sameBlock && target.length > 2 && !door) bad.push(`${f} -> ${path}`);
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
