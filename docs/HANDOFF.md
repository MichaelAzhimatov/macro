# Handoff — how to continue this project in a new session

Read this first in any new session. The coach plan (owner request) is docs/COACH.md. It is kept up to date by the controller.
Last updated: 2026-11-28.

## 1. Start a new session in four steps

1. Start a Claude Code session on the repo `MichaelAzhimatov/macro`, in the cloud
   environment **"macro"** (it allows USDA hosts and package registries).
2. Paste this as the first message:

   > You are the controller for the macro app. Read docs/HANDOFF.md, MISSION.md,
   > CLAUDE.md, BLOCKS.md, TASKS.md, docs/DESIGN.md and docs/DATA.md, then continue from
   > "Next steps" in HANDOFF.md. Use the builder and checker agents defined in
   > .claude/agents/. Work in lanes (one git worktree per builder under
   > /home/user/lanes/<x>, branch lane-<x>), plan-first, checker before every merge.

3. Re-upload the owner's private files if a private check is needed (they are never in
   the repo): the old log (`log.html`), the food table (`macro.js` or its PDF), and the
   training-brief pages. Put them in `private/` (git-ignored).
4. Rebuild local data if needed: `node scripts`-free steps are in
   `src/4-food-data/4.1-usda/README.md` (download the USDA files into `data/raw/`, then
   run the build command; ~2 minutes, ~200 MB memory).

## 2. How the team works (unchanged rules)

- **Roles:** controller (the main session: plans, writes task cards, merges, owns 6.0
  design and the block map), **builders** (`.claude/agents/builder.md`, one block at a
  time in their own lane), **checkers** (`.claude/agents/checker.md`, fresh-eyes review
  before any merge; a separate security checker for server/auth work).
- **Loop:** task card → builder sends PLAN (≤15 lines) → controller approves → tests first →
  code → `npm run check` (and `npm run build` for UI) → READY report → checker review →
  fixes → controller merges into main and pushes.
- **Lanes:** `git worktree add /home/user/lanes/<x> -b lane-<x> main`, then
  `ln -s /home/user/macro/node_modules /home/user/lanes/<x>/node_modules`. Do NOT use the
  Agent tool's automatic worktree isolation (it deletes an empty worktree while the
  builder waits for plan approval).
- **Follow-up work stays with the builder who wrote the code.**
- **Private checks** (controller only, never committed): import the owner's real log,
  re-price real meals, resolve real exercise names — scripts live in the session
  scratchpad and read `private/`.
- **Nothing personal in the repo.** Fixtures are invented.

## 3. State at handoff

`main`: storage v2 merged; 1,293 tests green, app builds (see BLOCKS.md).

Home side (done on main): log box, Log screen (today + history with tap-to-expand day
detail), My foods, onboarding with starting targets, Review / Health / Progress screens,
two-page swipe, phone storage, import/export of the old log and food table, USDA
database (469k foods), prices table, review data for the 14-day review.

In progress (branches pushed to GitHub as `lane-a` … `lane-d`):

| Lane | Branch | Work | Status |
|---|---|---|---|
| A | lane-a | Fresh builder (6.16 onward): 6.16 plan screen, 5.5 day plan, 5.7 adaptive targets, 6.17 food coach, instructions/favourites/summary — merged | Small follow-ups (favourites in restore, layout, flaky timing tests) |
| C | lane-c | Merged: v2 follow-ups, D1 probe, phone-owned row tables (DATA.md §9) | Next: links card (docs/BACKEND.md §5) |
| D | lane-d | Storage v2 (A1 + B) merged; builder retired (context full) | Free |
| B | lane-b | Fresh builder: more exercises, erase, plates/warm-ups/supersets, copy meals, restore, set types + RPE (in review) | |

## 4. Decisions already made (do not re-open without the owner)

- Test build: a private claude.ai artifact (single-file build of main: inline index-*.js + css, localStorage shim; the lazy `instructions-*.js` chunk published next to it via `files`) at https://claude.ai/artifact/NCykm45DS7hq5abRevvQFH — rebuild from `dist/` and republish after merges.
- Each kind of data lives in one table; a day is a view; everything else links by id. Correcting a food re-counts every linked meal (past days too); a new brand/type is a new food row and old days keep the old one.
- Home: plain card names (no 1–6), macro meters two per row, calorie split, one pace line; no `low` while the day is in progress.

- No AI in counting; AI plans and judges only. Unknown food → loud; word-only unknowns
  may "Log anyway" (meal name marked "not counted: …"); quantities or known foods without
  an amount block logging.
- Two pages: Home and a distraction-free Workout page. Book-style drill-down.
- Card 1 is "Log"; tapping a past day expands it in place (owner request).
- Prices live in their own table, never next to macros (docs/DATA.md).
- Owner's food table and log are private; other users start from USDA data.
- Sync: server arbitrates with If-Match / If-None-Match: * (412/428); meals and
  exercises carry ids; deletes are tombstones; foods deleted only explicitly; coach lists
  are pull-only on phones. Sync must pass the multi-device simulation before merging.
- Connector auth: OAuth (works on every claude.ai plan); owner signs in once with the
  OWNER_TOKEN; 5 wrong tries lock for 15 minutes.
- Starting targets: Mifflin–St Jeor; protein and fat floor use a reference weight
  (BMI 25); unsafe "lose" goals are refused with a "speak with a doctor" message.

## 5. Next steps (in order)

1. (done) Lane D: 0.4 + 4.1.1 + 5.1 merged after three security rounds.
2. (done) Lane C: sync redesign merged. Next: lane D wires sync into the app (settings screen: server URL + key, status, review-and-confirm damaged data). Then storage v2 (lane C): one table per kind, rows linked by id (DATA.md §5–7; owner decisions recorded there). Plan for an async IndexedDB store (in-memory copy, write-behind).
3. (done) Lane A: 2.1/2.2 merged (private check: 52 exact all correct, 11 suggested, 3 multi-exercise unresolved).
4. (done) Workout side: 2.3, 6.4 (one-line sets, rest timer, auto-advance, restore), 2.4 rest timer, 3.2 lift progress. Remaining: routine editor screen, custom exercises + confirming suggested names.
5. Deploy — no longer blocked by code (phone-owned rows merged). Owner priority: back end first — links card, server columns, coach tools (docs/BACKEND.md §5). Deploy needs the owner's free Cloudflare account: follow docs/DEPLOY.md, then add the
   connector in claude.ai.
6. Phase 5: sharing with other people (per-user auth, onboarding for newcomers).
