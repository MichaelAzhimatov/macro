// 2.4 rest-timer — tests for the beep (Web Audio is faked; no sound is made)
import { afterEach, describe, expect, it } from 'vitest';
import { beep, unlockAudio, resetAudio } from './beep';

interface Log { created: number; resumed: number; freq?: number; started?: number; stopped?: number; gain: number[] }
function fakeAudio(state = 'suspended'): Log {
  const log: Log = { created: 0, resumed: 0, gain: [] };
  const node = () => ({ connect: () => node() });
  class FakeContext {
    state = state; currentTime = 10; destination = {};
    constructor() { log.created++; }
    async resume() { log.resumed++; this.state = 'running'; }
    createOscillator() {
      return { ...node(), frequency: { setValueAtTime: (v: number) => { log.freq = v; } }, start: (t: number) => { log.started = t; }, stop: (t: number) => { log.stopped = t; } };
    }
    createGain() {
      const set = (v: number) => { log.gain.push(v); };
      return { ...node(), gain: { setValueAtTime: set, linearRampToValueAtTime: set } };
    }
  }
  (globalThis as { AudioContext?: unknown }).AudioContext = FakeContext;
  return log;
}
afterEach(() => { resetAudio(); delete (globalThis as { AudioContext?: unknown }).AudioContext; });

describe('beep', () => {
  it('unlockAudio creates the context once and resumes it', async () => {
    const log = fakeAudio();
    await unlockAudio();
    await unlockAudio();
    expect(log.created).toBe(1);
    expect(log.resumed).toBeGreaterThanOrEqual(1);
  });
  it('plays about 200 ms at 880 Hz with the gain ramped up and down (no click)', async () => {
    const log = fakeAudio('running');
    await unlockAudio();
    beep();
    expect(log.freq).toBe(880);
    expect(log.stopped! - log.started!).toBeGreaterThan(0.15);
    expect(log.stopped! - log.started!).toBeLessThan(0.3);
    expect(log.gain[0]).toBe(0);                         // starts silent
    expect(log.gain.at(-1)).toBe(0);                     // ends silent
    expect(Math.max(...log.gain)).toBeGreaterThan(0);
  });
  it('does nothing, and does not throw, when there is no Web Audio or it fails', async () => {
    expect(() => beep()).not.toThrow();
    await expect(unlockAudio()).resolves.toBeUndefined();
    (globalThis as { AudioContext?: unknown }).AudioContext = class { constructor() { throw new Error('blocked'); } };
    await expect(unlockAudio()).resolves.toBeUndefined();
    expect(() => beep()).not.toThrow();
  });
});
