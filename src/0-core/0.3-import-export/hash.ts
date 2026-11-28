// 0.3 import-export — a small stable text hash, so ids made from content are the same on every device
/** FNV-1a (32 bit) as base-36 text. Not secret; only for stable ids. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** True for an id that `normalizeDay` made up for a meal or exercise that arrived without one (a letter and a short hash).
 *  Real ids (from the app or the connector) always contain a dash, so the two never look alike. */
export const isMadeUpId = (id: string): boolean => /^[mx][0-9a-z]{1,7}$/.test(id);
