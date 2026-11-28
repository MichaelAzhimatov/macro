// 6.1 two-page-swipe — tests for the scroll-position helper
import { describe, expect, it } from 'vitest';
import { pageIndex } from './index';

describe('6.1 pageIndex', () => {
  it('is the page nearest the scroll position', () => {
    expect(pageIndex(0, 400, 2)).toBe(0);
    expect(pageIndex(199, 400, 2)).toBe(0);
    expect(pageIndex(201, 400, 2)).toBe(1);
    expect(pageIndex(400, 400, 2)).toBe(1);
  });

  it('clamps overscroll to the first and last page', () => {
    expect(pageIndex(-60, 400, 2)).toBe(0);
    expect(pageIndex(900, 400, 2)).toBe(1);
  });

  it('is 0 when the width is not measured yet', () => {
    expect(pageIndex(100, 0, 2)).toBe(0);
  });
});
