---
name: app-playwright-suite
description: "Writes and repairs Playwright specs with role locators, web-first assertions and no fixed sleeps, then runs them twice. Use when an app needs tests that can run again, or a suite must be fixed. Adapted from testdino-hq/playwright-skill (MIT, cite the source)."
---

# Playwright suite

Adapted from `testdino-hq/playwright-skill` (v2.5, MIT). Cite the source and the Playwright version.
Write specs a person can read. Prove each one twice before you trust it.

## Rules
1. Locate by role and name first: `getByRole("button", { name: "Save" })`. Use a test id or the app's own named class (`.gallery-item`) only when no role fits.
2. Never chain CSS classes or a deep selector path.
3. Use web-first assertions: `await expect(locator).toBeVisible()`, or `expect.poll` for a value that changes. No `waitForTimeout` in a test.
4. One spec file per flow. Each test starts fresh and shares no state. Put the session stub and the network routes in one helper under `tests/helpers/`.
5. Sign-in: save `storageState` once into `session.json`. Never commit it. Never type a password in a spec.
6. Stub the network from `mock-data.json` and block every other host. A test must not write real data.
7. Run twice: `npx playwright test <spec> --reporter=line`. A flake is a finding, not a retry.
8. On a failure, read the error and the trace. Fix the app or the spec, never the assertion.
9. Keep `playwright`, `@playwright/test` and `axe-core` installed together. Without a `package.json`, a single `npm install <one>` removes the others.
10. Keep `outputDir` out of `test-results/`: Playwright deletes its output folder at the start of every run.

## Counting limits
- A fixed sleep in a test.
- A locator that chains CSS classes, or a deep selector path.
- A test that writes or deletes shared records.
- A spec that loads another app, or the wrong origin.
- A run that passes once and fails on the second run.
- An `outputDir` that shares a folder with saved evidence.

## Report
Give the command, the two run results, the specs added and the flows they cover.
Say which flow has no test yet.
