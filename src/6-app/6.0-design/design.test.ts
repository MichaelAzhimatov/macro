// 6.0 design — tests: every colour token exists in light and dark mode
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const [light = '', dark = ''] = css.split('@media (prefers-color-scheme: dark)');
const COLOURS = ['--paper', '--card', '--ink', '--ink-2', '--ink-3', '--rule', '--accent', '--good', '--over'];

describe('6.0 design', () => {
  it.each(COLOURS)('defines %s in light and dark', (token) => {
    expect(light).toContain(`${token}:`);
    expect(dark).toContain(`${token}:`);
  });

  it('keeps touch targets at least 44px', () => {
    expect(css).toMatch(/--tap:\s*44px/);
  });
});
