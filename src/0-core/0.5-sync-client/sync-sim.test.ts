// 0.5 sync-client — the sync acceptance gate: random multi-device runs must end identical, lossless and without resurrections
import { describe, it, expect } from 'vitest';
import { simulate, type Mode } from './sim/simulate';

const SEEDS = Number(process.env.SIM_SEEDS ?? 50), STEPS = Number(process.env.SIM_STEPS ?? 300);
const modes: Mode[] = process.env.SIM_MODE ? [process.env.SIM_MODE as Mode] : ['fake', 'real'];

describe('sync simulation', () => {
  it.each(modes)(`${SEEDS} seeded runs of ${STEPS} random operations, %s server`, async (mode) => {
    const failures: string[][] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const bad = await simulate(seed, STEPS, mode);
      if (bad.length) failures.push(bad);
    }
    expect(failures.length, `${failures.length}/${SEEDS} seeds failed\n` + failures.slice(0, 3).map((f) => f.join('\n')).join('\n\n')).toBe(0);
  }, 120_000);
});
