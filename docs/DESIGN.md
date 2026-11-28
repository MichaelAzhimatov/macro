# Design

Simple, like a phone app. Tap and type. Nothing to learn.

## Layout

- **Four tabs at the bottom:** Today · Train · Progress · Me.
- **Today:** one text box at the top ("what did you eat?"), then what's left for the
  day as big numbers, then warnings (only if something is off), then the meal list.
- **Train:** your routines as big buttons. In a workout: one exercise per screen,
  last session's numbers pre-filled, one large "set done" button, rest timer on top.
- **Progress:** weight, lifts, body. Charts show raw readings and the average.
- **Me:** goals, targets, food table, export.

## Rules

- One main action per screen, reachable with the thumb.
- Touch targets at least 44 px. Text at least 15 px; key numbers large.
- Numbers in a monospace face so columns line up.
- Colour carries meaning only: one accent, one "over" colour, one "good" colour.
- Works in light and dark mode.
- No decoration, no animations beyond the timer, no gamification.

## Starting look

Taken from the original log, simplified: condensed headings (Barlow Condensed),
IBM Plex Sans for text, IBM Plex Mono for numbers; paper background, steel-blue
accent, green for training, amber for over-target. Defined once as tokens in
block `6.0-design`.
