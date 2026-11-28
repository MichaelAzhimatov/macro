// 2.4 rest-timer — a short beep for phones that cannot vibrate (iOS Safari); every call is guarded, never throws
let ctx: AudioContext | null = null;

/** Create or resume the audio context. Call it from a tap (the ✓ that starts the rest): phones only allow sound after one. */
export async function unlockAudio(): Promise<void> {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
  } catch { ctx = null; }   // blocked or unsupported: stay silent
}

/** About 200 ms at 880 Hz; the volume ramps up and down so there is no click. */
export function beep(): void {
  try {
    if (!ctx) return;
    const t = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(880, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
    gain.gain.linearRampToValueAtTime(0, t + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  } catch { /* sound is optional */ }
}

/** For tests. */
export const resetAudio = () => { ctx = null; };
