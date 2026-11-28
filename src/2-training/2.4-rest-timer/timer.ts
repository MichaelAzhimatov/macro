// 2.4 rest-timer — the pure core: what the clock shows, from wall-clock milliseconds (never from counting ticks)
export interface Timer { startedAt: number; restSec: number }
export interface TimerState { phase: 'rest' | 'over'; remainingSec: number; overSec: number; label: string }

/** A look more than this many seconds after zero is too late to buzz: the moment has gone. */
export const BUZZ_WINDOW_SEC = 5;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** `now` is Date.now(). A phone that was locked for ten minutes just reads a later `now`. */
export function timerState(timer: Timer, now: number): TimerState {
  const elapsed = Math.max(0, now - timer.startedAt) / 1000;
  if (elapsed < timer.restSec) {
    const remainingSec = Math.ceil(timer.restSec - elapsed);
    return { phase: 'rest', remainingSec, overSec: 0, label: clock(remainingSec) };
  }
  const overSec = Math.floor(elapsed - timer.restSec);
  return { phase: 'over', remainingSec: 0, overSec, label: `+${clock(overSec)}` };
}

/** Add or take away seconds (works in either phase); the rest time never goes below zero. */
export const adjust = (timer: Timer, deltaSec: number): Timer => ({ ...timer, restSec: Math.max(0, timer.restSec + deltaSec) });

/** End the rest at once (it then reads as over; the screen usually dismisses it). */
export const skip = (timer: Timer): Timer => ({ ...timer, restSec: 0 });

/** True on the one look that first sees zero crossed, and only if that crossing was recent. */
export function shouldBuzz(prev: TimerState | null, next: TimerState): boolean {
  return prev?.phase === 'rest' && next.phase === 'over' && next.overSec <= BUZZ_WINDOW_SEC;
}
