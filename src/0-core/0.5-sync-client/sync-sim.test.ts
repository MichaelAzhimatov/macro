// 0.5 sync-client — the sync acceptance gate: random multi-device runs must end identical, lossless and without resurrections
// (the same gate against the real 0.4 handler and the real 5.1 tools lives in tests/integration/)
import { describe, it, expect } from 'vitest';
import { simulate, fakeEnv } from './sim/simulate';

const SEEDS = Number(process.env.SIM_SEEDS ?? 50), STEPS = Number(process.env.SIM_STEPS ?? 300);

describe('sync simulation', () => {
  // 'lax' is a server that ignores If-Match: the client must still end up right, because every pull re-marks what the server lacks
  it.each([true, false])(`${SEEDS} seeded runs of ${STEPS} random operations on 3 phones and a connector (strict server: %s)`, async (strict) => {
    const failures: string[][] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const bad = await simulate(seed, STEPS, fakeEnv(strict));
      if (bad.length) failures.push(bad);
    }
    expect(failures.length, `${failures.length}/${SEEDS} seeds failed\n` + failures.slice(0, 3).map((f) => f.join('\n')).join('\n\n')).toBe(0);
  }, 120_000);
});
