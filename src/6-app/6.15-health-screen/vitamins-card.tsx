// 6.15 health-screen — the vitamins and minerals report: a verdict, a range and where the numbers come from, per nutrient
import { Card, Heading, Label, Row } from '../6.0-design/index';
import type { vitaminRows } from './health-view';

type VRow = ReturnType<typeof vitaminRows>[number];
const Line = ({ text }: { text: string | null }) => (text ? <div><Label>{text}</Label></div> : null);

export function VitaminsCard({ rows, empty }: { rows: VRow[] | null; empty: string | null }) {
  return (
    <Card>
      <Heading>Vitamins and minerals</Heading>
      <Line text={empty} />
      {rows?.map((r) => (
        <div key={r.nutrient}>
          <Row text={`${r.label}: ${r.verdict}`} meta={`${r.range} · ${r.coverage}`} />
          <Line text={r.lab} />
          <Line text={r.context} />
          <Line text={r.confirm.length ? `To confirm: ${r.confirm.join(' · ')}${r.moreConfirm ? ` · and ${r.moreConfirm} more` : ''}` : null} />
          <Line text={r.confirmEmpty} />
        </div>
      ))}
    </Card>
  );
}
