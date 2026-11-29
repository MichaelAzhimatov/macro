# Data — tables and columns

Every table holds one kind of fact. Macros never live next to prices, so a price
change can never touch a nutrition number.

```
 SHARED (same for everyone, rebuilt monthly)      PER USER (private)
 ┌──────────────┐                                 ┌──────────────┐     ┌───────────┐
 │ foods (one table: USDA rows + own rows, §8) │◀── names, meal items, prices link by id │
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

## 2. `my_foods` — the user's own foods (private; in storage v2 these are rows of the one `foods` table, §8)

What the parser actually reads. Small (tens to hundreds of rows), fast, exact.
A food enters here once — from USDA, a label photo, or the user's own measurement —
and then logging never needs a search again.

| Column | Type | Example | Why |
|---|---|---|---|
| id | text, key | f-3c9e… | stable; every link points here, so a rename never breaks one |
| key | text, unique | greek | the word the parser matches (other spellings in `food_names`) |
| per | g · unit | g | per gram (or ml) or per item |
| unit_g | number / null | 40 | grams in one unit (per-unit foods) |
| cal … fiber | numbers ≥ 0 | 1.00, 0.088, … | per gram, or per unit |
| source | label · measured · usda · reference | label | provenance, shown everywhere |
| fdc_id | integer / null | 2345678 | link to `usda_foods` if it came from there |
| barcode | text / null | | for scanning |
| bare_g | number / null | 120 | grams assumed when named without amount ("tomato") |
| note | text | 24 Nov batch yield | context |
| updated | date | 2026-11-24 | when the numbers last changed |

Saved meals live in `saved_meals` / `saved_meal_items` (section 7) and link to foods by id.

> Server storage (block 0.4) still keeps validated JSON per kind in `user_data`; it moves to the tables in sections 1–6 with storage v2.

## 3. `prices` — what food costs (private, separate on purpose)

One row per price seen. History is kept, so cost trends are possible; the newest row
per food is the current price.

| Column | Type | Example | Why |
|---|---|---|---|
| id | key | | |
| food_id | → foods.id | f-3c9e… | which food |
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
| `workout_entries` | exercise done in a day | at, exercise, variant |
| `workout_sets` | set done (section 6) | entry, n (order), load, reps |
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

Set ids are made when the set is created and stored on the set; they never depend on position (order is `n`). Deleting an entry tombstones the entry row and hides all its sets on every phone. **Undo of a delete makes a new id**: the tombstone stays, the restored item is a new row, so a stale copy of the old one can never bring it back.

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
| kind | weight · bodyweight · assisted · timed | weight | how load and reps are read (assisted: less is stronger; timed: reps are seconds) |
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

## 7. Links — one truth per item (owner rule)

Every item is stored once, in its own table. Anything that uses it stores only its `id`
(plus the amount), never a copy of its numbers, so an edit in one place shows up
everywhere that links to it.

| Table | One row per | Links |
|---|---|---|
| `food_names` | spelling the parser accepts ("oats", "oatmeal") | food_id → `foods` (§8) |
| `saved_meals` | meal or dish the user saved ("chicken pasta") | name, servings (default 1), note |
| `saved_meal_items` | ingredient in a saved meal | meal_id → `saved_meals`, food_id → `foods` (§8), grams, position |
| `meal_items` | ingredient in a logged meal | meal_id → `meals`, food_id → `foods` (§8), grams; saved_meal_id when logged from one |
| `routines` | routine the user made ("Training A") | — |
| `routine_exercises` | exercise slot in a routine | routine_id → `routines`, exercise_id → library, position, sets, reps, load, rest |
| `sessions` (section 5) | workout done | routine_id → `routines` (null for an ad-hoc one) |
| `workout_sets` (section 6) | set done | session_id → `sessions`, exercise_id → library |
| `prices` (section 3) | price seen | food_id → `foods` (§8) |
| `exercise_names` | confirmed alias / custom exercise | exercise_id → library |

- Change a food's numbers → every saved meal using it, and its cost, is new at once.
- Change a routine → the next session starts from it; past sessions keep what was done.
- A linked item is never hard-deleted while something links to it: it is marked deleted,
  stays readable for history, and drops out of search and pickers.
- Totals (a meal's macros, a day's totals, a routine's volume) are computed from the links
  by one function each, never stored as a second copy.

**Past logged meals (owner decision, 2026-11-28):** logged meals link to foods like
everything else.
- **Correcting a food** (the numbers were wrong) edits that one row, and every meal that
  links to it — past days included — is re-counted at once.
- **Switching** to another brand or type is a **new food row**. Old days keep linking to the
  old food; new days use the new one. The old food is marked "replaced by …", stays for
  history and drops out of the parser, so it can't be picked by mistake.
- Editing a food asks once: "Fix this food (re-counts past meals)" or "New brand / type
  from today". New foods are validated before they enter the table.
- Imported old meals that can't be split into foods keep their counted numbers, marked
  "not linked", until confirmed.

## 8. One food table (owner rule, 2026-11-29)

There is exactly **one** table of foods. Today the same food can sit in three places
(`usda_foods`, the user's own food list, and a copied `ref` inside a food); storage v2
card C folds them into one:

| Column | Example | Why |
|---|---|---|
| id | usda-2345678 · f-3c9e… | every link points here |
| owner | null · user id | null = shared USDA row (read-only, refreshed monthly); else the user's own food |
| source | usda · label · measured · reference | provenance |
| fdc_id, name, brand, barcode, category | | as in §1 |
| per, unit_g, serving_g, serving_text | | basis and portions |
| cal … fiber, micros | | the numbers, once |
| ref_food_id | usda-171287 | "estimated from" link for missing vitamins — a link, never a copy |
| replaced_by | f-9a1… | a new brand replaced it (old days keep linking here) |
| overrides | usda-2345678 | the user's correction of a shared row; their links resolve here |
| rev, deleted | | sync |

- **"My foods" is not a second table:** it is the user's `food_names` rows (their word →
  food id). Picking a USDA food adds a name that links to the USDA row; nothing is copied.
- **Fixing a food:** the user's own row is edited in place. A shared USDA row is never
  edited (other users rely on it); correcting one creates the user's own row with
  `overrides: usda-…`. For that user every link to the USDA row — past meals included —
  resolves to their row, so the correction re-counts past days and there is still one truth
  per user.
- **Phone offline:** the phone keeps the rows it links to, under the same ids, as a cache it
  never edits and refreshes on sync. It is not a second truth.
- **Prices** stay in their own table and link by food id (§3).
- Acceptance test (card C): the schema has one foods table; no other table or stored blob
  holds food numbers; every meal item, saved-meal item, name and price links by `food_id`.

**Saved meals and dishes (owner question, 2026-11-29).** "Chicken pasta" with grams is one
`saved_meals` row plus one `saved_meal_items` row per ingredient (food_id → the one foods
table, grams). Logging "chicken pasta" (or "half chicken pasta", or 1 of 4 servings) writes a
`meals` row with `meal_items` copied from the saved meal, scaled by the portion — still
links to foods with grams, so a food correction re-counts it. Editing the saved meal later
(more pasta) changes future logs only; past days keep the grams actually eaten.

## 9. Data the phone owns syncs as rows too (2026-11-29)

Coach lists (review items, action items) are written by the coach and only pulled by
phones. Everything the **user** enters on the phone must sync both ways as row tables
(id, rev, deleted, same merge rule): `health_entries` (injuries, illnesses, protocols — the
coach can add rows too), `labs`, `context` (one row), `routines` + `routine_exercises`,
`exercise_names` (aliases and custom exercises), `profile` (one row), `plan` (one row), `food_prefs`
(one row), `favourites`. They are row tables in 0.2's `TABLES` like the log, with every row dated
2000-01-01 (they belong to no day); 6.x code keeps calling `loadList`/`saveList`, which 0.2 maps to
rows. The old blobs are moved once and kept. The coach writes `health_entries` rows through the same merge rule.
