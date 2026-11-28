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
