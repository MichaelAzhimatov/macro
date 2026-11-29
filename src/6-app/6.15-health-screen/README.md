# 6.15 health-screen
What: the Health section: vitamins and minerals (verdict, range, coverage, what to confirm), lab results, injuries / illnesses / protocols with a "which joint?" question, and latitude / diet context.
In: a 6.5 `Snapshot` and `App`, `onChange`, `onBack`. Out: `HealthScreen`; pure view-models and form checks in `health-view.ts` (`healthReport`, `vitaminRows`, `labRows`, `entryRows`, `jointSuggestion`, ...).
Lab values are shown as typed and never interpreted; no doses. A joint is suggested from the words (5.4) but only the user confirms it.
