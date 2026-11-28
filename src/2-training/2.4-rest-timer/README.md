**2.4 rest-timer** — the rest clock after each set: counts down, buzzes once at zero, then counts up.
In: `timerState(timer, Date.now())`, `adjust`, `skip`, `shouldBuzz`; the `RestTimer` component and `restTimerSlot(seconds, dismiss)` for the Workout page.
Always computed from wall-clock time, so a locked phone or a swipe to Home loses nothing. A buzz more than 5 s after zero is skipped. No permissions are requested.
At zero it vibrates and also beeps (Web Audio, `sound` prop, default on). Call `unlockAudio()` from the ✓ tap that starts the rest: phones allow sound only after a tap.
