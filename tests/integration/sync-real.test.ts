// 5.1 integration — the sync acceptance gate against the real 0.4 handler and the real 5.1 connector tools
import { describe, it, expect } from 'vitest';
import { simulate, type SimEnv } from '../../src/0-core/0.5-sync-client/sim/simulate';
import { realServer } from './real-server';
import { connectorOps } from './connector-ops';

const SEEDS = Number(process.env.SIM_SEEDS ?? 50), STEPS = Number(process.env.SIM_STEPS ?? 300);
/** Three phones; the connector is Claude calling the real tools; the coach's list comes from the connector, not from the sim. */
const realEnv = (): SimEnv & { close: () => void } => {
  const server = realServer();
  return { server, devices: ['A', 'B', 'C'], label: 'real', drop: ['coach'], extra: (rand, o, nextId) => connectorOps(rand, o, server, nextId), close: server.close };
};

describe('sync simulation, real server', () => {
  it(`${SEEDS} seeded runs of ${STEPS} random operations`, async () => {
    const failures: string[][] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const env = realEnv();
      const bad = await simulate(seed, STEPS, env).finally(env.close);
      if (bad.length) failures.push(bad);
    }
    expect(failures.length, `${failures.length}/${SEEDS} seeds failed\n` + failures.slice(0, 3).map((f) => f.join('\n')).join('\n\n')).toBe(0);
  }, Number(process.env.SIM_TIMEOUT ?? 120_000));   // SIM_SEEDS=1000 needs about SIM_TIMEOUT=900000
});
