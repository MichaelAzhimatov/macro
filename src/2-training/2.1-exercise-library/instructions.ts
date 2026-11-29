// 2.1 exercise-library — step-by-step instructions (free-exercise-db, public domain), loaded only when first asked for
type Steps = Record<string, string[]>;

/** A cached loader: one fetch on success; a failed fetch (offline) is forgotten, so the next ask tries again. */
export function makeInstructions(load: () => Promise<Steps>) {
  let steps: Promise<Steps> | null = null;
  return async (id: string): Promise<string[]> => {
    steps ??= load().catch((e: unknown) => { steps = null; throw e; });
    return (await steps)[id] ?? [];
  };
}

/** The steps for an exercise id, or none. The file (~490 KB) is its own chunk, never in the main bundle. Rejects when it cannot be fetched. */
export const instructionsFor = makeInstructions(() => import('./instructions.json').then((m) => m.default as Steps));
