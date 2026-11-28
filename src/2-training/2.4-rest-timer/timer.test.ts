// 2.4 rest-timer — tests for the pure core, with an injected clock (milliseconds)
import { describe, it, expect } from 'vitest';
import { timerState, adjust, skip, shouldBuzz, BUZZ_WINDOW_SEC, type Timer } from './index';

const T0 = 1_000_000;
const t = (restSec: number): Timer => ({ startedAt: T0, restSec });
const at = (timer: Timer, sec: number) => timerState(timer, T0 + sec * 1000);

describe('timerState', () => {
  it('counts down from the rest time', () => {
    expect(at(t(120), 0)).toEqual({ phase: 'rest', remainingSec: 120, overSec: 0, label: '2:00' });
    expect(at(t(120), 18)).toMatchObject({ phase: 'rest', remainingSec: 102, label: '1:42' });
    expect(at(t(120), 119.2)).toMatchObject({ phase: 'rest', remainingSec: 1, label: '0:01' });
  });
  it('flips to over at exactly zero and counts up with a plus sign', () => {
    expect(at(t(60), 60)).toEqual({ phase: 'over', remainingSec: 0, overSec: 0, label: '+0:00' });
    expect(at(t(60), 78)).toMatchObject({ phase: 'over', overSec: 18, label: '+0:18' });
    expect(at(t(60), 60 + 754)).toMatchObject({ overSec: 754, label: '+12:34' });
  });
  it('survives the phone locking: a jump of 10 minutes at once lands in the right place', () => {
    expect(timerState(t(100), T0 + 600_000)).toMatchObject({ phase: 'over', overSec: 500, label: '+8:20' });
    expect(timerState(t(900), T0 + 600_000)).toMatchObject({ phase: 'rest', remainingSec: 300, label: '5:00' });
  });
  it('a clock that moves backwards never shows negative time', () => {
    expect(timerState(t(60), T0 - 5000)).toMatchObject({ phase: 'rest', remainingSec: 60 });
  });
  it('formats long rests with minutes only (no hours)', () => {
    expect(at(t(3600), 0).label).toBe('60:00');
  });
});

describe('adjust and skip', () => {
  it('+15 during rest adds time; -15 takes it away; never below zero', () => {
    expect(at(adjust(t(60), 15), 30)).toMatchObject({ phase: 'rest', remainingSec: 45 });
    expect(at(adjust(t(60), -15), 30)).toMatchObject({ remainingSec: 15 });
    expect(adjust(t(10), -15).restSec).toBe(0);
  });
  it('+15 during the overrun puts the clock back into rest with the right remainder', () => {
    const late = t(60);                                   // 70 s in: 10 s over
    expect(at(late, 70)).toMatchObject({ phase: 'over', overSec: 10 });
    expect(at(adjust(late, 15), 70)).toMatchObject({ phase: 'rest', remainingSec: 5, label: '0:05' });
    expect(at(adjust(late, 5), 70)).toMatchObject({ phase: 'over', overSec: 5 });
  });
  it('-15 during rest can cross into over', () => {
    expect(at(adjust(t(60), -15), 50)).toMatchObject({ phase: 'over', overSec: 5 });
  });
  it('does not change the original timer', () => {
    const a = t(60);
    adjust(a, 15);
    expect(a.restSec).toBe(60);
  });
  it('skip ends the rest at once', () => {
    expect(at(skip(t(60)), 0)).toMatchObject({ phase: 'over', overSec: 0 });
  });
});

describe('shouldBuzz', () => {
  const s = (sec: number) => at(t(60), sec);
  it('buzzes once, on the first look that sees zero crossed', () => {
    expect(shouldBuzz(s(59), s(60))).toBe(true);
    expect(shouldBuzz(s(60), s(61))).toBe(false);
    expect(shouldBuzz(s(10), s(30))).toBe(false);
  });
  it('after a long lock it does not buzz late: the moment has gone', () => {
    expect(shouldBuzz(s(50), s(60 + BUZZ_WINDOW_SEC))).toBe(true);
    expect(shouldBuzz(s(50), s(60 + BUZZ_WINDOW_SEC + 1))).toBe(false);
    expect(shouldBuzz(s(50), s(600))).toBe(false);
  });
  it('no previous look means no buzz (a timer first shown already over)', () => {
    expect(shouldBuzz(null, s(70))).toBe(false);
  });
  it('adding time after the buzz lets it buzz again at the new zero', () => {
    const extended = adjust(t(60), 30);
    expect(shouldBuzz(timerState(extended, T0 + 89_000), timerState(extended, T0 + 90_000))).toBe(true);
  });
});
