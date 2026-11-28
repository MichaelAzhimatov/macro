// 0.3 import-export — a small stable text hash, so ids made from content are the same on every device
/** FNV-1a (32 bit) as base-36 text. Not secret; only for stable ids. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
