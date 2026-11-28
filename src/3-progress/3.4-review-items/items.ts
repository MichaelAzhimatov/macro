// 3.4 review-items — review items written by the coach: type, validation, sorting, counts
import { validateList, asObj, text, optText, isoDate, oneOf } from '../../0-core/0.3-import-export';

export interface ReviewItem {
  id: string;
  title: string;
  status: 'settled' | 'open';
  summary: string;
  todo?: string;
  date: string;
}

export const validateReviewItems = (raw: unknown) =>
  validateList<ReviewItem>(raw, (r) => {
    const o = asObj(r);
    const todo = optText(o, 'todo', undefined);
    return {
      id: text(o, 'id'), title: text(o, 'title'), status: oneOf(o, 'status', ['settled', 'open']),
      summary: optText(o, 'summary', ''), ...(todo === undefined ? {} : { todo }), date: isoDate(o, 'date')!,
    };
  });

/** Open first, then newest first. Returns a new array. */
export const sortReview = (items: ReviewItem[]): ReviewItem[] =>
  [...items].sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.date.localeCompare(a.date));

export const counts = (items: ReviewItem[]) => ({
  settled: items.filter((i) => i.status === 'settled').length,
  open: items.filter((i) => i.status === 'open').length,
});
