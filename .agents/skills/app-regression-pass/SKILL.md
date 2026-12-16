---
name: app-regression-pass
description: "Runs the eval round twice and checks that both runs agree, then keeps the flows as repeatable Playwright specs with screenshot baselines. Use after a fix round or when the user wants tests that can run again."
---

# Regression pass

Use after a fix round, or when the user wants tests that can run again.
Do not edit the app in this pass.

## Rule
Run the eval round twice. Both runs must agree.
This is the check: `node tools/eval_round.mjs` twice, then compare the record count, the card count and every eval result.
If any number differs, stop. A difference is a finding, not a reason to run a third time.

## Setup
1. Install `@playwright/test` in the project and Chromium.
2. Record the origin, the build hash and the fixture.
3. Save a signed-in state once as `session.json` and reuse it. Never commit it.

## Specs
1. `tests/smoke.spec.js`: load, sign-in screen, list count, one search, one filter, one detail view, and no uncaught console error.
2. `tests/flows.spec.js`: one test per flow the user named, plus one per fixed bug in `FIX-ORDER.md`.
3. Stub Dataverse and Graph from `mock-data.json`, as `tools/prove_mock_load.mjs` does. Block every other host.
4. Assert on text and roles, not on CSS classes.
5. Keep each test independent: a fresh page and no shared state.

## Visual baseline
1. Capture `visual/baseline/<screen>-<width>.png` at 1500, 768 and 390 px.
2. Compare later runs with `toHaveScreenshot`, max diff 0.2 percent.
3. Do not accept a new baseline without the user's yes.

## Run
- Run `node tools/eval_round.mjs` twice. Both runs must agree.
- If an app spec set exists (for example the ACT tests in `tests/`), also run `npx playwright test --reporter=line` twice. Both runs must pass.
- Save the output and the command in `REGRESSION.md`.

## Rules
- A flaky test is a finding. Do not hide it with a retry loop.
- Do not write or delete shared records from a test.
- A suite that tests another app does not count for this app. Say so.

## Report
Give: runs made, the numbers that agreed, specs added, tests passed on both runs, screens covered, baselines added, and any flake.
