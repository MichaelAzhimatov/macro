// 2.3 live-session — the plate calculator: which plates go on each side of the bar for a typed load
export const BAR = 45;
export const PLATES = [45, 35, 25, 10, 5, 2.5];

/** Plates per side, biggest first, for a total `load` on a bar of `bar` lb. `left` is what cannot be loaded with these plates (per side). */
export function platesPerSide(load: number, bar = BAR, plates = PLATES): { plates: number[]; left: number } {
  let side = Math.max(0, (load - bar) / 2);
  const out: number[] = [];
  for (const p of plates) while (side + 1e-9 >= p) { out.push(p); side -= p; }
  return { plates: out, left: Math.round(side * 100) / 100 };
}

/** One line for the screen, e.g. "Per side: 45 + 25 + 10" or "Just the bar". */
export function plateText(load: number, bar = BAR, plates = PLATES): string {
  if (!(load > 0)) return '';
  if (load < bar) return `Lighter than the ${bar} lb bar.`;
  const { plates: ps, left } = platesPerSide(load, bar, plates);
  return `${ps.length ? `Per side: ${ps.join(' + ')}` : 'Just the bar'}${left ? ` (${left} lb per side cannot be loaded)` : ''}`;
}
