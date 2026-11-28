// 6.0 design — Chart: an inline SVG line chart; tap anywhere on it to pick the nearest point
import type { TargetedMouseEvent } from 'preact';

export interface ChartPoint { x: string; y: number }
const W = 320, H = 180, LEFT = 50, RIGHT = 14, TOP = 22, BOTTOM = 26;
/** Short axis numbers: 8.1k, 950, 12.3. */
export const axisLabel = (n: number) => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10));
const valueLabel = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });

/** Where each point sits in the 320 x 180 drawing; a flat series or a single point never divides by zero. */
export function layout(points: ChartPoint[]) {
  const ys = points.map((p) => p.y);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const span = hi - lo || 1;
  const n = points.length;
  return {
    lo, hi,
    xs: points.map((_, i) => (n === 1 ? (LEFT + W - RIGHT) / 2 : LEFT + (i * (W - LEFT - RIGHT)) / (n - 1))),
    ys: points.map((p) => (hi === lo ? (TOP + H - BOTTOM) / 2 : H - BOTTOM - ((p.y - lo) / span) * (H - TOP - BOTTOM))),
  };
}

/** The point whose x is closest to `x` (in drawing units). */
export const nearest = (xs: number[], x: number) => xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best]! - x) ? i : best), 0);

interface Props { points: ChartPoint[]; unit: string; selected?: number; onPick: (i: number) => void; label: string; format?: (y: number) => string }

export function Chart({ points, unit, selected, onPick, label, format }: Props) {
  const { xs, ys, lo, hi } = layout(points);
  const tap = (e: TargetedMouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onPick(nearest(xs, ((e.clientX - box.left) / box.width) * W));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step) { e.preventDefault(); onPick(Math.min(points.length - 1, Math.max(0, (selected ?? 0) + step))); }
  };
  const s = selected !== undefined ? selected : -1;
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} tabIndex={0} onKeyDown={key}>
      <line class="grid" x1={LEFT} x2={W - RIGHT} y1={H - BOTTOM} y2={H - BOTTOM} />
      <text class="axis" x={LEFT - 6} y={(hi === lo ? ys[0]! : H - BOTTOM) + 4} text-anchor="end">{axisLabel(lo)}</text>
      {hi !== lo && <text class="axis" x={LEFT - 6} y={TOP + 4} text-anchor="end">{axisLabel(hi)}</text>}
      <text class="axis" x={LEFT} y={H - 6} text-anchor="start">{points[0]?.x}</text>
      {points.length > 1 && <text class="axis" x={W - RIGHT} y={H - 6} text-anchor="end">{points[points.length - 1]!.x}</text>}
      <polyline class="line" points={xs.map((x, i) => `${x},${ys[i]}`).join(' ')} />
      {xs.map((x, i) => i !== s && <circle key={i} class="dot" cx={x} cy={ys[i]} r={points.length > 40 ? 2 : 3.5} />)}
      {s >= 0 && points[s] && (
        <>
          <circle class="sel" cx={xs[s]} cy={ys[s]} r={6} />
          <text class="val" x={Math.min(W - RIGHT - 24, Math.max(LEFT + 24, xs[s]!))} y={Math.max(12, ys[s]! - 12)} text-anchor="middle">{format ? format(points[s].y) : `${valueLabel(points[s].y)} ${unit}`}</text>
        </>
      )}
      <rect class="hit" x={0} y={0} width={W} height={H} onClick={tap} />
    </svg>
  );
}
