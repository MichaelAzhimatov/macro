# Mission

Read this before every task. It is short on purpose.

## What we are building

One phone app that does the job of a nutritionist and a personal trainer.
Food, workouts, weigh-ins and body measurements live in **one log**.

Anyone starts the same way: their weight, their goal (lose, gain, maintain),
what they eat. The app counts instantly and honestly. Coaching (plans, reviews,
judgement) comes from the user's own Claude chat through a connector.

## Who it is for

First one person who logs every day and trains 3–4 times a week.
Then friends. Maybe the public later. Build for the first person, but never
put one person's data or habits into the code.

## The principles (these do not bend)

1. **No AI in counting.** Food is a table lookup plus arithmetic. Same input,
   same answer, under one second.
2. **AI plans, taps log.** During a workout, logging is taps only and works offline.
3. **One log.** Every kind of entry lives in the same day record.
4. **Every number shows where it came from:** `label`, `measured`, `usda`, `reference`.
5. **Honest uncertainty.** Show how much of a meal was itemised (`q`), raw weigh-ins
   next to the average, how many readings a trend rests on.
6. **Loud when unknown.** An unrecognised food is flagged, never silently guessed.
7. **Blunt and numeric.** No streaks, badges or cheerleading. Warnings appear only
   when something is off.
8. **Fast and simple.** If logging takes longer than typing one sentence, people stop.
9. **No personal data in the repo.** Tests use made-up data only.

## How you fit in

You build or check one numbered block (see `BLOCKS.md`). Your task card says which
block, why it exists, what goes in and out, and which tests must pass. Follow the
rules in `CLAUDE.md`. When unsure, ask the controller; do not guess.
