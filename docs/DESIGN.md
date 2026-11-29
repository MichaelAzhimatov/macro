# Design

Simple, like a phone app. Tap and type. Nothing to learn.

## Two pages, one app

People open the app for food many times a day, and train only a few hours a week.
So the app has two pages side by side. Swipe between them.

```
 ┌──────────────┐  swipe  ┌──────────────┐
 │    HOME      │ ──────▶ │   WORKOUT    │
 │ food, day,   │ ◀────── │ training     │
 │ brief, body  │         │ only         │
 └──────────────┘         └──────────────┘
```

**Home (opens by default)** — everything except the workout itself:
- One text box at the top: "what did you eat?"
- What's left today, as big numbers
- Warnings, only when something is off
- Today's meals
- Today's training brief (what's planned), with a "start workout" button
- Weight, progress and body further down
- Goals, targets, food table and export behind a settings icon

**Workout (swipe right)** — a quiet room. Training only:
- Routines as big buttons (Training A, Recovery B, …)
- In a session: one exercise per screen, last session's numbers pre-filled,
  one large "set done" button, rest timer on top
- **Nothing else:** no food, no calories, no warnings, no injuries, no notifications
- A running session and timer keep going if you swipe back to Home

Both pages write to the same log. The split is only how the user sees it.

## Each page works like a book

The top level of each page is its **cover**: the title and a few highlights.
Tap anything to go one level deeper; back goes up one level. Never more than
three levels deep.

### Home

Modelled on the original "Training Brief": a cover with the key numbers and what
needs doing, then one card per section. Each card shows a one-line summary; tap to
go in.

```
HOME (cover)
  highlights: calories left · protein left · weight (14-day mean) · goal
  action items: next decision + date · open to-dos (only if any)
  [ what did you eat? ]
  │
  ├─ 1 Today     → today's meals, macros left, warnings, weigh-in, sleep, notes
  │                └ My foods: food table with provenance, standard meals
  ├─ 2 Workout   → opens the Workout page (same as swiping right)
  ├─ 3 Plan      → current program: split, routines, loads, progression rules,
  │                staged additions, return-to-training phases
  ├─ 4 Review    → the whole system: each input marked settled or open,
  │                with what to do; supplements keep / skip
  ├─ 5 Health    → vitamins and minerals (14-day report: range, coverage,
  │                verdict, foods to confirm), lab results, injuries,
  │                illnesses and sicknesses, protocols, red flags,
  │                appointments and tests to book
  └─ 6 Progress  → weight trend, body measurements, photos, lift progress,
                   check-in protocol, history and archive
```

**Where sections 3–5 come from:** the coach (the user's Claude chat, through the
connector) writes them during the 14-day review, as structured items, not free
pages. The app only stores and shows them. Nothing personal is hard-coded.

| Item type | Fields |
|---|---|
| Review item | title, status (settled / open), summary, what to do, date |
| Action item | title, due date, status |
| Health entry | kind (injury / illness / protocol), status, start, end, notes, joint (for injuries) |
| Lab result | test (e.g. vitamin D 25-OH, ferritin, B12), value, unit, date, note |
| Plan | routines, rules, staged additions with start weeks |

### Workout

```
WORKOUT (cover)
  highlights: last workout · this week's sessions
  ├─ Training A  ──▶  WORKOUT A
  ├─ Recovery B        exercise list, each with sets × reps × load
  └─ + New workout     [ Start ]   [ + Add exercise ]
                         │
                         ▼
                    EXERCISE (one per screen)
                      Set 1   145 lb × 10   ✓
                      Set 2   145 lb × 10   ✓
                      Set 3   145 lb × 10   ○   ← pre-filled from last time
                      [ + Add set ]
                      rest timer on top after each ✓
                         │  last set done
                         ▼
                    next exercise opens automatically
                         │  all done (or any time)
                         ▼
                    [ Finish workout ] → summary → saved to the log
```

**Set rows are one line each:** set number, load, reps, done mark. Load and reps are
pre-filled from the last session; tap a number to change it, tap ✓ to save the set.

**Fully adjustable during a session:** add an exercise anywhere, skip one, reorder,
add or remove sets, finish early. Changes to a workout's plan can be saved back to
the saved workout or kept for today only.

## Rules

- One main action per screen, reachable with the thumb.
- Touch targets at least 44 px. Text at least 15 px; key numbers large.
- Numbers in a monospace face so columns line up.
- Colour carries meaning only: one accent, one "over" colour, one "good" colour.
- Works in light and dark mode.
- No decoration, no animations beyond the timer and the page swipe, no gamification.

## Starting look

Taken from the original log, simplified: condensed headings (Barlow Condensed),
IBM Plex Sans for text, IBM Plex Mono for numbers; paper background, steel-blue
accent, green for training, amber for over-target. Defined once as tokens in
block `6.0-design`.
