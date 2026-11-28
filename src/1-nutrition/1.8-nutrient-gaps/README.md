# 1.8 nutrient-gaps
What: for each tracked vitamin and mineral over a window of complete days: average intake, share of the adult reference, how much of the energy came from foods that have the value, a state (low / ok / over-UL / unknown), and up to 3 of your own foods that have it.
In: days, a 1.2 food table, a 5.2 profile (sex, age), window (default 14), optional `today`. Out: `nutrientReport(...)` → 14 rows. Meals are read through their ingredient list (the parser), so foods without a value add nothing and lower "known"; the average is a lower bound.
Unknown is never 0: under 50 % known the state is "unknown"; under 70 % of the reference is "low"; sodium is never "low"; limits that apply only to supplements are not applied to food. No diagnosis, no supplement doses.
