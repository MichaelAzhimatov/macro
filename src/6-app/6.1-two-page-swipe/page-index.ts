// 6.1 two-page-swipe — which page a horizontal scroll position is showing
export function pageIndex(scrollLeft: number, width: number, count: number): number {
  if (width <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / width)));
}
