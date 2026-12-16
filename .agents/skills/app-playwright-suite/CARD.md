# Card: app-playwright-suite

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: An app needs specs that run again, or a suite must be fixed.
- Inputs: App origin, `mock-data.json`, `session.json`.
- Output: `tests/`, run output.
- Proof: Two runs, both passing, command in the report.
- Limits: No writes to shared records. No password in a spec. Keep `playwright`, `@playwright/test` and `axe-core` installed together. Keep `outputDir` out of `test-results/`.
- Failures that count: a fixed sleep, a chained-class locator, a test that writes shared data, a spec on another app or origin, a second run that differs from the first, an output folder that holds saved evidence.

## Eval

- Case: Run the full ACT suite twice against the served build.
- Pass rule: Both runs pass and no counting limit is broken.
- Result: pass on 2026-12-10: `tests/act-list.spec.js` (4 tests: 41 records, Has Notes filter plus reset, search, one detail view) and `tests/act-smoke.spec.js` (3 tests). 7 passed in 6.3 s and 6.1 s. No sleeps; one named class locator, `.gallery-item`, because the cards have no role. `tests/list.spec.js`, which belonged to another app, is deleted. `playwright.config.js` keeps the output in `test-results-pw/`.
