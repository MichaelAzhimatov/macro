// 6.3 home-page — the Home cover: highlights, action items, and six section cards
import type { ComponentChildren } from 'preact';
import { Button, Card, Flag, Heading, Label, Meter, Split, Stat, StatGrid } from '../6.0-design/index';
import { homeSummary, type HomeInput } from './summary';

export interface HomeProps extends HomeInput {
  logBox: ComponentChildren;     // slot: the 6.2 log box
  onWorkout: () => void;
  onToday?: () => void;          // opens the Today screen
  onReview?: () => void;
  onHealth?: () => void;
  onProgress?: () => void;
  onSettings?: () => void;
  onPlan?: () => void;
}

export function HomePage({ logBox, onWorkout, onToday, onReview, onHealth, onProgress, onSettings, onPlan, ...input }: HomeProps) {
  const s = homeSummary(input);
  const cards: [string, string, (() => void)?][] = [
    ['Log', s.cards.today, onToday], ['Workout', s.cards.workout, onWorkout], ['Plan', s.cards.plan, onPlan],
    ['Review', s.cards.review, onReview], ['Health', s.cards.health, onHealth], ['Progress', s.cards.progress, onProgress],
  ];
  return (
    <main>
      <div><Heading>Home</Heading>{onSettings && <Button ghost onTap={onSettings}>Settings</Button>}</div>
      {logBox}
      <StatGrid>
        <Stat value={String(s.calLeft)} caption="cal left" over={s.calLeft < 0} />
        <Stat value={String(s.proteinLeft)} caption="protein left" over={s.proteinLeft < 0} />
      </StatGrid>
      {s.split && <Split {...s.split} />}
      {s.meters.map((m) => <Meter key={m.label} {...m} />)}
      {s.pace && <Flag>{s.pace}</Flag>}
      <Label>{s.weightLine}{s.goal ? ` · goal: ${s.goal}` : ""}</Label>
      {s.flags.map((f) => <Flag key={f}>{f}</Flag>)}
      {s.nextAction && <Label>Next: {s.nextAction}</Label>}
      {cards.map(([title, line, tap]) => (
        <Card key={title} onTap={tap}><Heading>{title}</Heading><Label>{line}</Label></Card>
      ))}
    </main>
  );
}
