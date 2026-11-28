# Data — tables and columns

Every table holds one kind of fact. Macros never live next to prices, so a price
change can never touch a nutrition number.

```
 SHARED (same for everyone, rebuilt monthly)      PER USER (private)
 ┌──────────────┐                                 ┌──────────────┐     ┌───────────┐
 │ usda_foods   │──── copied once, confirmed ───▶ │ my_foods     │◀────│ prices    │
 └──────────────┘                                 └──────────────┘     └───────────┘
                                                    ▲      ▲                ▲
                                          composites┘      └ log (days,     │
                                                             meals, sets)   │
                                                  receipts ── receipt_lines ┘
                                                  receipt_aliases (learned)
```

## 1. `usda_foods` — the reference library (shared, read-only)

Built from USDA FoodData Central by block 4.1. Nobody edits it; it is replaced by the
monthly refresh. Macros are **per 100 g**.

| Column | Type | Example | Why |
|---|---|---|---|
| fdc_id | integer, key | 2345678 | USDA's own id, links back to the source |
| name | text | Greek yogurt, plain, whole milk | searched |
| brand | text / null | Chobani | searched; null for generic foods |
| barcode | text / null | 00894700010045 | barcode scan (4.3); leading zeros kept |
| kind | branded · generic | branded | generic foods rank first in search |
| dataset | branded · foundation · sr_legacy | branded | where exactly it came from |
| category | text / null | Yogurt | filters and grouping |
| serving_g | number / null | 170 | "1 cup" style logging; null if serving is in ml |
| serving_text | text / null | 1 container (170 g) | shown to the user |
| cal, protein, carb, fat, sugar, fiber | numbers ≥ 0 | 100, 8.8, 4.7, 5.3, 2.9, 0 | the six numbers we track |
| usda_date | date | 2026-10-29 | which release; shown with provenance |

Plus a full-text index over name + brand.

## 2. `my_foods` — the user's own food table (private)

What the parser actually reads. Small (tens to hundreds of rows), fast, exact.
A food enters here once — from USDA, a label photo, or the user's own measurement —
and then logging never needs a search again.

| Column | Type | Example | Why |
|---|---|---|---|
| key | text, key | greek | the word the parser matches |
| per | g · unit | g | per gram (or ml) or per item |
| unit_g | number / null | 40 | grams in one unit (per-unit foods) |
| cal … fiber | numbers ≥ 0 | 1.00, 0.088, … | per gram, or per unit |
| source | label · measured · usda · reference | label | provenance, shown everywhere |
| fdc_id | integer / null | 2345678 | link to `usda_foods` if it came from there |
| barcode | text / null | | for scanning |
| bare_g | number / null | 120 | grams assumed when named without amount ("tomato") |
| note | text | 24 Nov batch yield | context |
| updated | date | 2026-11-24 | when the numbers last changed |

`composites` (standard meals): key, expands (e.g. "regular lunch" → full ingredient list).

> Server storage (block 0.4) still keeps validated JSON per kind in `user_data`; it moves to the tables in sections 1–6 with storage v2.

## 3. `prices` — what food costs (private, separate on purpose)

One row per price seen. History is kept, so cost trends are possible; the newest row
per food is the current price.

| Column | Type | Example | Why |
|---|---|---|---|
| id | key | | |
| food_key | → my_foods.key | greek | which food |
| date | date | 2026-11-28 | when |
| store | text | Lidl | prices differ by store |
| price | number | 5.49 | what was paid |
| amount | number | 907 | how much was bought |
| unit | g · ml · each | g | of what |
| per_100 | number (computed) | 0.61 | price per 100 g / 100 ml / item — what meals use |
| source | receipt · manual | receipt | provenance, like macros |
| receipt_id | → receipts.id / null | | the receipt it came from |

**Cost of a meal** = Σ (grams of each food × that food's current per_100 ÷ 100).
A food with no price shows "no price", never a guess.

## 4. Receipts — how prices get in

| Table | Columns |
|---|---|
| `receipts` | id, date, store, total, photo (file ref), status: pending · confirmed |
| `receipt_lines` | id, receipt_id, text as printed ("CHBN GRK YGT 32OZ"), price, amount, unit, food_key (null until matched) |
| `receipt_aliases` | store, printed text → food_key (learned once, reused forever) |

Flow:
1. User photographs the receipt.
2. The lines are read (the user's Claude chat through the connector reads the photo;
   an on-device reader can be added later). Reading a receipt is not counting macros,
   so AI is allowed here — but every line is shown for confirmation before saving.
3. Each line is matched to a food: first through `receipt_aliases` (exact, no AI), then
   suggested for anything new. The user confirms once; the alias is saved, so the next
   receipt from that store matches automatically.
4. Confirmed lines become `prices` rows.

## 5. The log — one table per kind (private)

Owner rule: **each kind of data lives in one place, and a day is only a view.** A day
does not own its meals or sets; each row carries its date, and tapping a day pulls that
date's rows from every table. One truth per fact.

| Table | One row per | Key columns (besides `id`, `date`, `rev`, `deleted`) |
|---|---|---|
| `meals` | meal logged | at, name, cal … fiber, q |
| `workout_sets` | set done (section 6) | exercise_id, set_no, load, reps |
| `sessions` | workout session | name, routine_id, start, end, minutes |
| `weighins` | weigh-in | at, lb |
| `sleep` | night | bed, wake, hours |
| `body` | measurement | at, site (waist, chest …), value |
| `notes` | day note | text |

Every row has a stable `id` and its own `rev`; a delete sets `deleted` (a tombstone), so
sync merges row by row — higher rev wins, ties by canonical JSON, no clocks. On the phone
these are IndexedDB stores indexed by `date` (and `workout_sets` by `exercise_id`); on the
server, D1 tables of the same shape. `Day` (block 0.1) stays as the view the screens use,
built by one function from the tables.

Meals store the expanded ingredient list and their macros at the time of logging, so later
food-table edits never silently rewrite history.

> Migration (block 0.2 v2): today rows sit inside per-date day records with per-entry ids
> and revs; v2 splits them into the tables above, keeps the old copy, and must pass the
> multi-device simulation again before it merges.

## 6. `workout_sets` — every set ever done (private)

One row per set — this table is where sets live (section 5). Charts, the day view and the
coach all read these rows; there is no second copy.

| Column | Type | Example | Why |
|---|---|---|---|
| id | text, key | s-7f3a… | stable across devices (sync) |
| date | date | 2026-11-28 | x-axis of every chart |
| exercise_id | → library id | barbell-squat | groups history by exercise (aliases resolved) |
| exercise | text | Barbell Squat | name as shown |
| variant | text / null | tempo | kept apart from the plain lift |
| session | text / null | Training A | which routine it was done in |
| set_no | integer | 1 | order within that exercise that day |
| load | number | 185 | lb; assistance for assisted lifts (less is stronger) |
| reps | integer | 8 | |
| volume | number (computed) | 1480 | load × reps (bodyweight lifts use that day's weight) |
| e1rm | number (computed) | 234 | estimated one-rep max, Epley |

Per exercise and date, a **session point** is drawn from its sets: top load, top-set reps,
total reps, volume, best e1RM. Questions like "average over 4 weeks", "change since the
first session" or "total volume this week" are plain functions over these rows (3.7),
so every screen and the coach connector get the same answer.
