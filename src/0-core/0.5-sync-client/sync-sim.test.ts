// 0.5 sync-client — the sync acceptance gate: random multi-device runs must end identical, lossless and without resurrections
import { describe, it, expect } from 'vitest';
import { simulate } from './sim/simulate';

const SEEDS = Number(process.env.SIM_SEEDS ?? 50);
describe('sync simulation', () => {
  it(`${SEEDS} seeded runs of 300 random operations on 3 phones and a connector`, async () => {
    const failures: string[][] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const bad = await simulate(seed, Number(process.env.SIM_STEPS ?? 300), process.env.SIM_STRICT !== '0');
      if (bad.length) failures.push(bad);
    }
    expect(failures.length, `${failures.length}/${SEEDS} seeds failed\n` + failures.slice(0, 3).map((f) => f.join('\n')).join('\n\n')).toBe(0);
  }, 120_000);
});
