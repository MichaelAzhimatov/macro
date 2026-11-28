# 1.4 guardrails
What: warns only when a nutrient is off, using biology-matched windows (protein 1 day, carb/fiber 3, fat/cal/sugar 7).
In: `Day[]` oldest→newest (last = today) and `Targets`. Out: `Flag[]` (every breach, `[]` if none); multi-day windows exclude today.
