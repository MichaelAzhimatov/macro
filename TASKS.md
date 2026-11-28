# Task board — Phase 0 (foundation)

**Phase done when:** the engine is ported, every block has tests, and a private
check re-prices the owner's real logged meals to the same numbers.

A task is released only when everything in "Needs" has merged.
Sequential tasks stay in the same lane (same builder).

| Task | Block | Needs | Lane | Status |
|---|---|---|---|---|
| T0 | Decide stack, set up repo, test runner, CI | — | controller | open |
| T1 | 0.1 data model: Day, Meal, Exercise, Food (with provenance) | T0 | A | open |
| T2 | 1.2 food table: format, loader, made-up test foods | T1 | A | open |
| T3 | 1.1 parser: longest-key-first, unit rules, unmatched warnings | T2 | A | open |
| T4 | 1.3 day totals | T1 | B | open |
| T5 | 1.4 guardrails: per-nutrient windows, thresholds from targets | T4 | B | open |
| T6 | 1.5 closer: grid search, scoring, top 3 | T3, T4 | A | open |
| T7 | 0.3 import/export: read the old log format, JSON export | T1 | C | open |
| T8 | 4.1 prep: USDA download, slim to 6 nutrients, SQLite search | T2 | D | open |
| T9 | 6.0 design system: tokens and parts | T0 | controller | open |
| T10 | Private regression check on the owner's real log (never committed) | T3, T7 | controller | open |

Parallel from the start: lanes A, B, C, D after T1.
