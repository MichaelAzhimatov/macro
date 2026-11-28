// 6.8 section-screens — what the Review screen shows, as plain data
import { sortReview, counts, type ReviewItem } from '../../3-progress/3.4-review-items/index';

export interface ReviewRow { id: string; title: string; status: string; summary: string; todo: string | null; date: string }

export function reviewView(items: ReviewItem[]): { summary: string; empty: string | null; rows: ReviewRow[] } {
  const c = counts(items);
  return {
    summary: `${c.open} open · ${c.settled} settled`,
    empty: items.length ? null : 'No review yet — your coach writes these during the 14-day review.',
    rows: sortReview(items).map((i) => ({ id: i.id, title: i.title, status: i.status, summary: i.summary, todo: i.todo ? `To do: ${i.todo}` : null, date: i.date })),
  };
}
