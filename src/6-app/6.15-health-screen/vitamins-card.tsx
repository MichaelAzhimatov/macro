// 6.15 health-screen — vitamins and minerals: what to confirm once, then one compact row per nutrient that can be judged (tap for details)
import { useState } from 'preact/hooks';
import { Badge, Block, Card, Heading, Note } from '../6.0-design/index';
import type { vitaminView } from './vitamin-view';

export function VitaminsCard({ view, empty }: { view: ReturnType<typeof vitaminView> | null; empty: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Heading>Vitamins and minerals</Heading>
      {empty && <Note>{empty}</Note>}
      {view?.see && (
        <Card>
          <Heading>To see your vitamins</Heading>
          <Block>
            {view.see.note && <Note>{view.see.note}</Note>}
            {view.see.items.map((t) => <Note key={t}>{t}</Note>)}
            {view.see.more > 0 && <Note>and {view.see.more} more</Note>}
          </Block>
        </Card>
      )}
      {view?.rows.map((r) => (
        <Card key={r.nutrient} onTap={() => setOpen(open === r.nutrient ? null : r.nutrient)}>
          <div><b>{r.label}</b> <Badge text={r.badge.text} tone={r.badge.tone} /></div>
          <Note>{r.range}</Note>
          {open === r.nutrient && r.details.map((d) => <Note key={d}>{d}</Note>)}
        </Card>
      ))}
      {view?.undecided && <Note>{view.undecided}</Note>}
    </>
  );
}
