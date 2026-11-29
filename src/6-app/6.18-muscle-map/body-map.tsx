// 6.18 muscle-map — the body map card: front and back outlines in plain shapes, each region shaded by sets vs range, tap for its line
import { useState } from 'preact/hooks';
import { Card, Heading, Label, Note, Row } from '../6.0-design/index';
import { BACK, FRONT, OUTLINE, type Region } from './map-data';
import type { MuscleView, Status } from './muscle-sets';

/** 6.0 tokens only: in range good, under low, over over, nothing or not ranged the rule colour. */
const FILL: Record<Status, string> = { in: 'var(--good)', under: 'var(--low)', over: 'var(--over)', none: 'var(--rule)', unranged: 'var(--rule)' };
const WORD: Record<Status, string> = { in: 'in range', under: 'under', over: 'over', none: 'none', unranged: 'not ranged' };

function Figure({ x, parts, v, onPick }: { x: number; parts: typeof FRONT; v: MuscleView; onPick: (r: Region) => void }) {
  const at = (r: Region) => v.regions.find((g) => g.region === r)!;
  return (
    <g transform={`translate(${x} 0)`}>
      {OUTLINE.map(([bx, by, w, h], i) => <rect key={`o${i}`} x={bx} y={by} width={w} height={h} rx={6} fill="none" stroke="var(--ink-3)" />)}
      {parts.flatMap(([r, boxes]) => boxes.map(([bx, by, w, h], i) => (
        <rect key={`${r}${i}`} x={bx} y={by} width={w} height={h} rx={4} fill={FILL[at(r).status]} role="button" tabIndex={0}
          aria-label={at(r).line} onClick={() => onPick(r)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onPick(r); }} />
      )))}
    </g>
  );
}

export function MuscleMap({ title, view }: { title: string; view: MuscleView }) {
  const [picked, setPicked] = useState<Region | null>(null);
  const line = picked && view.regions.find((r) => r.region === picked)!.line;
  return (
    <Card>
      <Heading>{title}</Heading>
      <svg viewBox="0 0 210 200" width="100%" role="group" aria-label="Body map: front and back">
        <Figure x={0} parts={FRONT} v={view} onPick={setPicked} />
        <Figure x={110} parts={BACK} v={view} onPick={setPicked} />
      </svg>
      <Label>Front · Back — tap a region</Label>
      {line && <Note>{line}</Note>}
      {view.note && <Note>{view.note}</Note>}
      {view.regions.map((r) => <Row key={r.region} text={r.label} meta={`${r.sets} ${r.sets === 1 ? 'set' : 'sets'} · ${WORD[r.status]}`} />)}
    </Card>
  );
}
