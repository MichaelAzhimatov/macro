// 6.8 section-screens — Review screen (read-only): items the coach wrote, open first
import { Button, Card, Heading, Label } from '../6.0-design/index';
import { reviewView } from './review-view';
import type { ReviewItem } from '../../3-progress/3.4-review-items/index';

export function ReviewScreen({ items, onBack }: { items: ReviewItem[]; onBack: () => void }) {
  const v = reviewView(items);
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Review</Heading>
      {v.empty ? <Label>{v.empty}</Label> : <Label>{v.summary}</Label>}
      {v.rows.map((r) => (
        <Card key={r.id}>
          <Heading>{r.title}</Heading>
          <Label>{r.status} · {r.date}</Label>
          <div>{r.summary}</div>
          {r.todo && <Label>{r.todo}</Label>}
        </Card>
      ))}
    </main>
  );
}
