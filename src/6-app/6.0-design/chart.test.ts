// 6.0 design — tests for the Chart's geometry (where points sit, which one a tap picks)
import { describe, expect, it } from 'vitest';
import { axisLabel, layout, nearest } from './chart';

const pts = (ys: number[]) => ys.map((y, i) => ({ x: `d${i}`, y }));

describe('6.0 chart layout', () => {
  it('puts later points further right and higher values higher up (smaller y)', () => {
    const { xs, ys, lo, hi } = layout(pts([100, 120, 110]));
    expect(xs[0]!).toBeLessThan(xs[1]!);
    expect(xs[1]!).toBeLessThan(xs[2]!);
    expect(ys[1]!).toBeLessThan(ys[2]!);
    expect(ys[2]!).toBeLessThan(ys[0]!);
    expect([lo, hi]).toEqual([100, 120]);
  });
  it('never makes NaN from a flat series or a single point', () => {
    for (const p of [pts([5, 5, 5]), pts([5])]) {
      const { xs, ys } = layout(p);
      expect([...xs, ...ys].every(Number.isFinite)).toBe(true);
    }
    expect(layout(pts([5])).xs).toHaveLength(1);
  });
  it('keeps everything inside the drawing', () => {
    const { xs, ys } = layout(pts([1, 50, 3, 90, 7]));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(320);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(180);
  });
});

describe('6.0 chart tap', () => {
  it('picks the nearest point, also with a hundred of them', () => {
    const { xs } = layout(pts(Array.from({ length: 100 }, (_, i) => i)));
    expect(nearest(xs, xs[37]! + 0.5)).toBe(37);
    expect(nearest(xs, -50)).toBe(0);
    expect(nearest(xs, 999)).toBe(99);
    const few = layout(pts([1, 2, 3])).xs;
    expect(nearest(few, (few[0]! + few[1]!) / 2 - 1)).toBe(0);
  });
});

describe('6.0 chart axis labels', () => {
  it('keeps them short enough for the margin', () => {
    expect([8095.6, 950.4, 12.34, 1000, 0.5].map(axisLabel)).toEqual(['8.1k', '950', '12.3', '1k', '0.5']);
  });
});
