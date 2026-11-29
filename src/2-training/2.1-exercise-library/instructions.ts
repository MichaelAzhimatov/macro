// 2.1 exercise-library — step-by-step instructions (free-exercise-db, public domain), loaded only when first asked for
let steps: Promise<Record<string, string[]>> | null = null;

/** The steps for an exercise id, or none. The file (~490 KB) is its own chunk, fetched once, never in the main bundle. */
export async function instructionsFor(id: string): Promise<string[]> {
  steps ??= import('./instructions.json').then((m) => m.default as Record<string, string[]>);
  return (await steps)[id] ?? [];
}
