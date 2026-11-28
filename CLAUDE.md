# Rules for every agent

Read `MISSION.md` first. These rules win over any other skill or habit,
including gstack's.

## Roles

- **Controller** — owns structure, `BLOCKS.md`, `TASKS.md` and the design system.
  Writes task cards and tests, assigns blocks, merges, runs the full suite.
- **Builder** — builds one block per task, edits only that block's folder.
  Never merges.
- **Checker** — reviews each finished block once, and runs browser checks at the
  end of each feature group. Never saw the builder's reasoning.

## Think first, then write

Nobody writes code before a plan is approved. The plan is short (under 15 lines)
and cheap; rewriting chunky code is not.

**Controller, before every task card:**
1. Find the smallest design that fully covers the block's job.
2. Check what already exists (other blocks, the standard library) before anything new.
3. Set a line budget on the card (e.g. "~80 lines + tests").

**Builder, before writing code**, send the controller a plan:

```
PLAN <block>
Approach:    the idea in 2–3 sentences
Files:       each file and its job
Size:        estimated lines, within the card's budget
Considered:  1–2 other ways and why this one is smaller or clearer
Reuses:      existing blocks or built-ins used
```

The controller approves or sends it back. Only then does coding start.
Over budget by more than 30 %? Stop and re-plan with the controller; do not push on.

**Always prefer:** less code over clever code, plain functions over frameworks,
data tables over branching logic, one clear way over options nobody asked for.

## Code structure

- Code lives in numbered blocks: `src/<group>/<block>/`, e.g. `src/1-nutrition/1.5-closer/`.
- Each block has: `index.ts` (the only public entry), its logic files,
  `*.test.ts`, and a 3-line `README.md` (what, inputs, outputs).
- Import other blocks **only** through their `index.ts`. Exception: test files may import another block's `fixtures` (made-up test data); app code never does.
- Dependencies point down: `6-app` → features (`1`–`5`) → `0-core`; core never imports a
  feature. A block may import another feature block only if BLOCKS.md lists it in its
  "Depends on" column (e.g. 1.1 → 1.2, 2.2 → 2.1, 3.2 → 2.1). No cycles. Need a new
  dependency? Ask the controller to add it to BLOCKS.md first.
- A file stays under 200 lines, a function under 40. Bigger → split into a sub-block
  (`1.5.1-…`).
- Every file starts with its number and job:
  `// 1.5 closer — finds meals that land the day inside every target`
- Removing a block = delete its folder and its line in `BLOCKS.md`.
- No new dependency without the controller's approval.

## Style

- All UI uses block `6.0-design` (tokens + parts). No raw colours, fonts or sizes
  anywhere else — a test fails the build if one appears.
- Need a new part? Ask the controller; it is added to 6.0 once.
- See `docs/DESIGN.md`.

## Testing

| Level | What | When |
|---|---|---|
| 1 | The block's own tests | Every change, by the builder |
| 2 | Full suite | Every merge, by the controller, and on every push (CI) |
| 3 | Code review | Once per block, when tests are green |
| 4 | Browser check at phone size | End of each feature group |

- Tests are written before the code, from the task card.
- The fix loop reruns tests only. After 3 failed fixes, stop and report to the controller.
- Report only failing tests, not whole logs.

## Finishing a task: the READY report

```
READY <block> <commit>
Changed:   files
Tests:     passed N / failed 0
Unverified:        what you did not check yourself, or none
Failed or skipped: anything that failed or never ran, or none
Also changed:      files outside your block, or none
```

## Data and privacy

- **No personal data in the repo, ever.** Fixtures are made up.
- `private/` is git-ignored. Real user files live there only for local checks run by
  the controller. Never read it unless your task card says so; never copy from it.
- No secrets in code. Keys go in environment settings.

## Commits

One logical change per commit. Message starts with the block number: `1.5: add closer scoring`.
