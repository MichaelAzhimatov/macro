# Handoff — how to continue this project in a new session

Read this first in any new session. It is kept up to date by the controller.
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

`main`: 25 blocks done, 318 tests green, app builds (see BLOCKS.md).

Home side (done on main): log box, Log screen (today + history with tap-to-expand day
detail), My foods, onboarding with starting targets, Review / Health / Progress screens,
two-page swipe, phone storage, import/export of the old log and food table, USDA
database (469k foods), prices table, review data for the 14-day review.

In progress (branches pushed to GitHub as `lane-a` … `lane-d`):

| Lane | Branch | Work | Status |
|---|---|---|---|
| A | lane-a | 2.1 exercise library (656 public-domain + 8 own), 2.2 routines | Built; last pass on name matching (private check: 49 of 66 real names resolve) |
| C | lane-c | **Sync redesign** (meal ids, tombstones, revs, If-Match), seeded multi-device simulation test as the acceptance gate; then 2.4 rest timer (plan approved) | Building; uncommitted work in the lane |
| D | lane-d | 0.4 sync server (security fixes, conditional writes), 4.1.1 USDA API + D1 export, 5.1 Claude connector (OAuth via @cloudflare/workers-oauth-provider@1.4.0, consent lockout) | Security review round 2: fixing G1 size cap on connector writes, G2 lockout via Workers rate-limit binding + handle-before-token, G3 /mcp byte cap + batch cap, G4 dependency placement |
| B | lane-b | — | Merged; free for the next task |

## 4. Decisions already made (do not re-open without the owner)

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

1. Lane D: finish security review of 0.4 + 5.1, fix, merge.
2. Lane C: sync redesign passes the simulation (50 seeds in CI, 1000 locally), checker
   review, merge. Then wire sync into the app (settings screen: server URL + key, status).
3. Lane A: finish exercise matching, merge 2.1/2.2.
4. Workout side: 2.3 live session, 6.4 Workout page (routines → exercise screen → one-line
   sets prefilled from last time → rest timer → finish), 2.5 progression, 3.2 lift progress.
5. Deploy (needs the owner's free Cloudflare account): follow docs/DEPLOY.md, then add the
   connector in claude.ai.
6. Phase 5: sharing with other people (per-user auth, onboarding for newcomers).
