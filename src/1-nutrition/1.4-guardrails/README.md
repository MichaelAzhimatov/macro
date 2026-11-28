# 1.4 guardrails
What: warns only when a nutrient is off, using biology-matched windows (protein 1 day, carb/fiber 3, fat/cal/sugar 7).
In: `Day[]`, `Targets`, `today`. Out: `Flag[]` (every breach, `[]` if none); only complete days (before today, with meals) count, so today never flags.
