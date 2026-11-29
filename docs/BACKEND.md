# Back end audit — every table, who writes it, who reads it, what links to what

Audit date 2026-11-29, against lane-c (main + phone-owned row tables, about to merge).
Purpose: the owner asked to split back end from front end and check that every table is
structured properly, connected properly, and has tools to write and read it.

## 1. What exists today

### A. Reference data (shared, read-only, same for every user)

| Table | Where | Holds | Written by | Read by |
|---|---|---|---|---|
| `usda_foods` (+ full-text index) | separate SQLite / D1 database | 469,405 foods: name, brand, barcode, kind, dataset, category, serving, 6 macros, 14 micros per 100 g | the 4.1 build script (monthly) | 4.1 search API (`/api/usda/…`), My Foods search |
| exercise library | `exercises.json` + `instructions.json` inside the app | ~660 exercises: muscles, equipment, level, joints, pattern, swap | the 2.1 build script | plan builder, safety rules, workout page, charts |

### B. The day log — row tables (one row per item, synced row by row)

Every row table has the same shape on the server: `user, id, date, rev, deleted, data (JSON), seq`.
The real fields live inside `data`.

| Table | One row per | Fields in `data` | Links |
|---|---|---|---|
| `meals` | meal logged | at, name (the ingredient text), cal, protein, carb, fat, sugar, fiber, q | **none** — numbers are stored, not linked to foods |
| `workout_entries` | exercise done on a date | at, exercise (**name text**), variant, note | to the library **by name**, resolved at read time |
| `workout_sets` | set done | entry → workout_entries.id, n, load, reps, t (w/d/f), rpe | ✔ to its entry by id |
| `sessions` | workout session (one per date) | name, start, end, minutes | **none** to the routine it came from |
| `weighins` | weigh-in (one per date) | at, lb | — |
| `sleep` | night (one per date) | bed, wake, hours | — |
| `body` | measurement | site, value, at | — |
| `notes` | day note (one per date) | text | — |

### C. Phone-owned data — row tables (merged 2026-11-29; all dated 2000-01-01)

| Table | One row per | Fields | Links |
|---|---|---|---|
| `health_entries` | injury / illness / protocol | kind, title, status, start, end, notes, joint | — (the coach can add rows too) |
| `labs` | blood test result | test, value, unit, on, note | — |
| `routines` | routine | name, pos | — |
| `routine_exercises` | exercise slot in a routine | routine → routines.id, n, exerciseId, sets, reps, load, restSec | ✔ to routine and library by id |
| `exercise_names` | confirmed alias or custom exercise | kind, name, exerciseId, v | ✔ to library by id |
| `favourites` | starred exercise | (id only) | ✔ to library by id |
| `context` | one row | v = {latitude, vegan} blob | — |
| `profile` | one row | v = intake blob (sex, age, height, weight, goal…) | — |
| `plan` | one row | v = {optionId, title, schedule weekday→routine ids, experience} blob | routine ids **inside a blob** |
| `food_prefs` | one row | v = {meals, allergies, avoid, lastCheckIn} blob | — |

### D. Still stored as whole records ("blobs"), not rows

| Record | Holds | Written by | Problem |
|---|---|---|---|
| `foods` | the user's whole food table + saved meals (composites) + delete markers | My Foods, import, restore, connector `add_food` | no food ids; foods merge by name; saved meals are **text** ("230g chicken + 200g rice"), not linked items |
| `targets` | the six daily targets | onboarding, weekly check-in, restore | fine as one record, but not a row like `profile` |
| coach lists `review`, `actions` | coach-written items | the coach (connector `save_item`); phones only pull | by design |
| `prices` | price list | **nobody** — the server accepts it, no screen or tool writes it | dead end |

### E. Phone only (never synced)

`session` (the workout in progress), sync URL and key, the change journal and cursors,
damaged-data copies. All correct to keep local.

## 2. Tools that write and read

| Who | Writes | Reads |
|---|---|---|
| The phone app (0.2 store) | every table above (row tables, blobs, lists) | the same |
| Sync server `/api/data/rows/<table>` | rows, merged by one rule, numbered | rows since a cursor |
| Sync server `/api/data/{foods,targets,list}` | the blobs and coach lists, with If-Match | the same |
| Your Claude chat (connector) | `log_meal`, `log_weight`, `add_food`, `save_item` (review/actions/health) | `today`, `closers`, `macro`, `review_data`, `get_lists` |

The connector can't do anything with workouts, routines, plans, labs, profile, targets,
vitamins, the day plan or the weekly check-in yet.

## 3. What is right

- One table per kind for the day log and for phone-owned data; every row has an id,
  a rev and a delete marker; one merge rule; sync is row by row and tested over 1,000
  multi-phone runs against the real server code.
- Every table checks its contents on the phone and on the server.
- Sets link to their exercise entry, routine slots link to routines and exercises,
  aliases/favourites link to exercises — all by id.

## 4. What is wrong or missing (back end only)

1. **Two food stores, no food ids.** `usda_foods` and the user's `foods` blob; picking a
   USDA food copies it. Owner rule (DATA.md §8): one `foods` table with ids; the user's
   names and corrections link to rows.
2. **Meals don't link to foods.** A meal stores its numbers and an ingredient text. Owner
   rule (§7): `meal_items` (meal_id, food_id, grams); numbers computed from the links, so
   a corrected food re-counts past meals.
3. **Saved meals are text.** Need `saved_meals` + `saved_meal_items` (food_id, grams).
4. **Workouts link to exercises by name.** `workout_entries.exercise` is the typed name;
   it should carry `exercise_id` (keep the typed name as shown text).
5. **Sessions don't say which routine they came from.** Add `routine_id`.
6. **The plan is a blob holding routine ids.** Make the schedule rows
   (`plan_days`: weekday → routine_id) or keep the blob but validate the ids exist.
7. **Prices have no writer** and link by food name. Make `prices` a row table linked by
   food id, with a writer (manual entry or the coach reading a receipt).
8. **Fields are hidden in JSON.** Every server table keeps its fields inside `data`, so
   the server can't search by food or exercise. Add real indexed columns for the link
   fields (food_id, exercise_id, routine_id, entry) so the coach tools can ask
   "all squat sets" or "every meal with oats" in one query.
9. **Targets and the coach lists** are the last non-row records besides foods. Targets
   should become a one-row table like `profile`; review/actions can stay coach lists.
10. **Connector tools are thin.** No tools for workouts, routines, plans (with the safety
    check), labs, profile/targets, vitamins, the day plan or the weekly check-in.

## 5. Suggested order

1. ✅ Merged lane C (phone-owned rows; stale-copy guard; restore respects deletes).
2. **Links card:** one `foods` table with ids + `food_names`; `meal_items`;
   `saved_meals` + items; `workout_entries.exercise_id`; `sessions.routine_id`;
   `prices` as rows by food id; targets as a row. Migration keeps old copies; the
   multi-phone gate covers the new tables. (Fixes 1–5, 7, 9.)
3. **Columns card:** real indexed columns for link fields on the server. (Fixes 8.)
4. **Coach tools card:** connector read/write tools for every table above, going through
   the same validators, merge rule and safety rules. (Fixes 10.)
5. Deploy.
