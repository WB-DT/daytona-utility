# CARD — core-web-vitals

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Job: find and fix LCP, INP and CLS problems on an HTML app page. Every fix needs a measured before and after.
- Tools: `tools/perf_round.mjs`, `tools/cwv_probe.mjs`, `tools/profile_longtask.mjs`. Budgets: `perf-report.md`.
- Source: adapted from `addyosmani/web-quality-skills` (MIT), not copied as is.

## Failures that count

- A fix is claimed with no re-measure.
- One run is used as proof.
- A metric is called bad with no runtime data.
- Field or CrUX numbers are given for this private page.
- The app is changed to make a test pass.
- Evidence under `test-results/` is deleted.

## Last run — 2026-12-10

- Page: `build/ACTPrerelease.html`, sha256 `e2327fdb8207`. Fixture: 41 records, data stubbed, Chromium, 1500x950.
- LCP 336 ms — good.
- INP 224 ms — needs work. The slowest action is the click that opens a record: 264 ms in `cwv_probe` (`test-results/cwv/cwv.json`).
- CLS 0.9 over the full journey — poor. 0.037 over the short journey. The largest single shift is the app grid at 296 ms, value 0.032.
- Longest task 102 ms, which is the first layout of the page CSS (`test-results/profile/trace.json`).
- Result: PASS. The skill named each cause from runtime data. No fix was made in this run. Findings stay open in `perf-report.md`.
