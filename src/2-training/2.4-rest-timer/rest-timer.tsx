// 2.4 rest-timer — the clock on screen: redraws every second from the real time, buzzes once at zero
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Stat } from '../../6-app/6.0-design/index';
import { beep } from './beep';
import { adjust, shouldBuzz, timerState, type Timer, type TimerState } from './timer';

/** Whatever should happen at zero besides the buzz (e.g. a notification). This block asks for no permissions. */
export interface Notifier { onZero(): void }

interface Props {
  seconds: number;                     // the exercise's rest time
  startedAt?: number;                  // when the set was done; default: now. A parent keeps it to survive remounting.
  onDone: () => void;                  // skip pressed
  notifier?: Notifier;
  sound?: boolean;                     // beep at zero too (default on); phones without vibration need it
  now?: () => number;                  // for tests
}

const buzz = () => { try { navigator.vibrate?.([200, 100, 200]); } catch { /* vibration is optional */ } };

export function RestTimer({ seconds, startedAt, onDone, notifier, sound = true, now = Date.now }: Props) {
  const [timer, setTimer] = useState<Timer>(() => ({ startedAt: startedAt ?? now(), restSec: seconds }));
  const [, redraw] = useState(0);
  const last = useRef<TimerState | null>(null);
  const state = timerState(timer, now());
  useEffect(() => {   // after the draw: buzz on the one look that first sees zero crossed
    if (shouldBuzz(last.current, state)) { buzz(); if (sound) beep(); notifier?.onZero(); }
    last.current = state;
  });
  useEffect(() => {
    const tick = () => redraw((n) => n + 1);
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);    // the clock jumps the moment the screen wakes
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return (
    <div>
      <Stat value={state.label} caption={state.phase === 'rest' ? 'rest' : 'over'} over={state.phase === 'over'} />
      <Button ghost onTap={() => setTimer(adjust(timer, -15))}>−15</Button>
      <Button ghost onTap={() => setTimer(adjust(timer, 15))}>+15</Button>
      <Button onTap={onDone}>Skip</Button>
    </div>
  );
}

/** Fits the Workout page's `restTimer(seconds, dismiss)` slot. */
export const restTimerSlot = (seconds: number, dismiss: () => void) => <RestTimer seconds={seconds} onDone={dismiss} />;
