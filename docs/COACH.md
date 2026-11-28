# Coach — the path from where you are to where you want to be

Owner request (2026-11-28): once a user enters their start, goal and limits, the app
builds the path — training plan and food plan — offers options (3, 4, 5 days…), and keeps
them safe: no exercise or stacking that invites injury, no diet that leaves vitamins short.
The same help the owner got from long chats, but ready at once, for anyone.

## Two layers

| Layer | Does | Where | AI? |
|---|---|---|---|
| **Rules** | builds plan options, checks every plan, finds nutrient gaps | in the app, instant, tested | no |
| **Talk** | asks about goals and limits, explains, adjusts on request | the user's own Claude chat via the connector (5.1); in-app chat maybe later | yes |

AI proposes; rules decide. A plan the AI writes is saved only if the rules accept it, so
a chat can never save an unsafe plan. Same principle as counting: no AI in the numbers.

## 1. Intake (what the path needs)

Start (weight, height, age, sex, activity), goal (lose / maintain / gain / strength /
fitness) and target (e.g. 175 lb by June), days a week available, session length,
equipment (gym, home, bodyweight), experience (new, some, years), limits (injuries, pain,
conditions — from Health 3.5), food limits (allergies, dislikes, diet). 5.2 already does
the first part.

## 2. Training plan builder (5.3)

Gives 2–3 options, each complete, e.g.:
- **3 days** full body A/B/C · ~45 min · rest between every session
- **4 days** upper/lower · 2 rest days
- **5 days** push/pull/legs + upper/lower · only with "some" experience or more

Each option shows days, rest days, exercises, sets × reps, weekly sets per muscle, and why.
Picking one writes routines (2.2) the Workout page already runs, with progression (3.2).

## 3. Safety rules (5.4) — checked on every plan, built or written by AI

Data per exercise (added to the 2.1 library table): main muscles, joint stress (spine,
shoulder overhead, knee, elbow, wrist), skill level, needs a spotter/rack, safer swap.

Rules (a data table, each with its reason in words):
- Same muscle group not trained hard on consecutive days (≥ 48 h).
- At most one heavy spinal-loading lift (squat, deadlift, good morning…) per session, and
  not on back-to-back days.
- Big compound lifts first, isolation after; no grip-heavy work before heavy pulls.
- Weekly hard sets per muscle within a range by experience (e.g. new 6–10, some 10–16,
  years 12–20); per session ≤ 10 for one muscle.
- At least 1 full rest day a week (2 for new lifters); deload every 4–6 weeks.
- Load rises ≤ 5–10 % a week; new lifters start with machines or simpler variants.
- An exercise that stresses a joint listed in Health is swapped for its safer variant, or
  left out with the reason shown.
- Red flags (chest pain, pregnancy, recent surgery, a doctor's restriction…) stop the
  builder with "speak with a doctor first" — like 5.2's unsafe-lose refusal.

## 4. Food plan and nutrients (5.5, 4.5, 1.8)

- Targets from 5.2; meals spread protein across the day; a day plan is built from the
  user's own foods first (closer 1.5), USDA foods when needed. Prices (§3 of DATA.md) can
  rank options by cost.
- **Vitamins and minerals:** USDA foods carry them; `usda_foods` and `my_foods` gain the
  key ones (vitamin A, C, D, E, K, B12, folate, iron, calcium, magnesium, potassium, zinc,
  sodium, omega-3). Daily reference amounts (RDA/AI and upper limits) by age and sex from
  the published DRI tables.
- **Gap report** over 14 days: "Vitamin D 35 % of reference; foods you already eat that
  have it: eggs, salmon". Above an upper limit → warn. Unknown values stay unknown
  (a food without vitamin data is not counted as zero; the report says how much is known).
- Allergies and diet limits filter every suggestion. No diagnosis, no supplement doses.

## 5. Talk through Claude (connector, 5.6)

New tools: `get_intake`, `plan_options` (calls 5.3), `check_plan` (5.4's verdict),
`save_plan` (only if 5.4 passes), `nutrient_gaps`, `day_plan`. The user talks in their own
Claude; Claude reads the numbers, proposes, and saves through the rules.

Free Claude plan: one custom connector is allowed, so a free user can add this app;
long planning chats count against the free plan's usage limits.

## Build order

1. 5.4 safety rules + exercise data (risk tags, swaps) — first, everything leans on it.
2. 4.5 nutrient columns + DRI table, 1.8 gap report.
3. 5.3 plan builder (options) → 6.15 plan screen (pick an option, see why).
4. 5.5 food day plan.
5. 5.6 connector coach tools.
