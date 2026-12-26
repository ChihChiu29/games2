# Critic-Then-Todo Self-Improvement Loop (`self_loop.md`)

A repeatable, high-rigor quality workflow driven by independent hostile audits and single-task verification gates. Triggerable anytime when the user says **"Let the director speak"** or invokes the critic-then-todo loop.

---

## Step 1 — Hostile Independent Audit ("Let the director speak")
- Launch a **fresh independent `self` subagent** (zero shared author bias) as a **Hostile Game Director Critic**.
- Instruct it to inspect the **actual files on disk** (code, data, CSS, art, build outputs, docs, tests) and criticize the build mercilessly as if it were not ready to ship.
- Require **concrete evidence** for every finding: exact file path, line numbers, entity/card/relic IDs, and reproduction steps, grouped by severity:
  - **S0** — Critical / Ship-Blockers (broken mechanics, softlocks, crashes, bypasses)
  - **S1** — Severe (faked features, UX/officeware defects, performance jank, missing feedback)
  - **S2** — Medium / Polish (dead CSS, accessibility, doc drift, test blind spots)

## Step 2 — Reset & Populate `<project>/todo.md`
- Clean out completed items from the previous round and write all new audit findings into `<project>/todo.md` in strict priority order (**S0 → S1 → S2**).
- Track live progress with explicit work-log tags:
  - `[done@YYYY-MM-DD HH:MM]` — Verified PASS by an independent QA agent and committed
  - `[ongoing]` — Currently being implemented or under QA verification (only 1 at a time)
  - `[not started]` — Queued

## Step 3 — Execute Tasks ONE BY ONE (Strict Independent QA Gate)
For each task in `<project>/todo.md`:
1. **Implement** the fix cleanly and add/update automated regression tests where applicable.
2. **Version & Build:** Bump `VERSION` / `CONTENT_VERSION`, add a brief changelog entry in `README.md`, and run the project's full build & test script (e.g. `./build.sh --ota`).
3. **Independent QA Verification:** Launch a **fresh independent `self` subagent** to audit the exact `git diff`, run tests & typecheck, verify built artifacts/checksums, and adversarially test edge cases.
4. **Gate Rule (No Skipping):**
   - If **VERDICT: FAIL** → fix every reported bug, bump version, rebuild, and invoke another **fresh independent QA subagent**. Repeat until **VERDICT: PASS** with zero blocking issues.
   - Only on **VERDICT: PASS** → mark the task `[done@YYYY-MM-DD HH:MM]`, mark the next task `[ongoing]` in `<project>/todo.md`, **commit & push** to `origin main`, and immediately proceed to the next task without stopping to ask.

## Step 4 — Repeat Until Clean
- Once all tasks in `<project>/todo.md` reach `[done@...]`, commit & push the milestone release, then optionally run **"Let the director speak"** again to start the next refinement round.
