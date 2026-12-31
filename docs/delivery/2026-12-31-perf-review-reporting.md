# Delivery record — Performance Review Reporting matches portal results

Lightweight Software Factory v4 stage record. The repo has no `factory/factory.yaml`, so `factoryctl` was not installed (installing it would add CI workflows, CODEOWNERS, and factory branches not requested for this task). The eight stage outputs are recorded here for traceability.

| Stage | Output | Verdict |
| --- | --- | --- |
| 00 Intake | Request: inspect `PerformanceReviewPortal.html` on origin/main and update `PerformanceReviewReporting.html` so portal-submitted results display properly; add EmployeeInformation team dropdowns for testing. Source: user chat, 2026-12-31. | Pass |
| 01 Triage | Type: feature/display fix. Risk: medium (single-file app, read-only Dataverse, CSP, auth/scope). Flags: shared app file with release copies, CSV contract additive, accessibility-sensitive dialog. | Pass |
| 02 Plan | `research/perf-review-reporting/decision.md` + `runs/20261231-090000-spec/plan.md`; alternatives compared in `runs/20261231-094500-compare/results.md`. | Pass |
| 03 Build | `PerformanceReviewReporting.html` updated (portal field selectors/fallback, KPI parser/scorecard, attendance/extended ratings, rating code normalization, EmployeeInformation team owner/department dropdowns, CSV columns) and synced to both release copies; `tools/check-performance-reporting.mjs` extended by 10 checks. | Pass |
| 04 Review | RSI loop: baseline 2/15 → round 1 **15/15** frozen held-out, **6/6** generated; no open weaknesses. `rsi/perf-review-reporting/rounds/1/summary.md`. Regressions found in review (axe scroll region focus, CSV cell formula neutralization) fixed before verify. | Pass |
| 05 Verify | `node tools/check-performance-reporting.mjs` → **139/139 passed** (129 original + 10 new; stubbed live, axe dark/light, 390 px mobile). Held-out and generated judge reruns on final app: 15/15 and 6/6. Release copies identical to root ignoring CRLF. | Pass |
| 06 Release | Published in commit `a1a8fbdc` to GitHub `main` on 2026-12-31. GitHub Pages built and `https://wb-dt.github.io/daytona-utility/PerformanceReviewReporting.html` serves the updated page (214,336 bytes). Live Playwright check in demo mode: 60 team-lead options plus default, Indigo Kelp 23 members, SR Management 1 member, Devon Ingram 8 members, KPI scorecard with 2 red period banners and 8-column header rows, EE/ME/BE codes and summary counts, attendance pill, 0 page errors. Round-table tracker entry for 2026-12-31 saved; snapshot `2b40792d` published. | Released |
| 07 Retro | Reusable findings: keep ordered Dataverse select fallbacks for new columns; portal KPI JSON stores only the current rating, so previous-rating display needs a portal change; derive test team pickers from `resolveScope` so demo and live match; update existing CSV checks when appending columns while keeping the prefix; run axe after adding scrollable tables; commit only task files when other sessions have unrelated edits in the tree, and push before triggering the round-table publisher so the snapshot lands on top of the code. No `factory/` changes proposed. | Recorded |

## Files touched

- `PerformanceReviewReporting.html`
- `release/daytona-utility-main/PerformanceReviewReporting.html`
- `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html`
- `tools/check-performance-reporting.mjs`
- `docs/PERFORMANCE-REVIEW-REPORTING.md`, `docs/delivery/2026-12-31-perf-review-reporting.md`
- `research/perf-review-reporting/**`, `rsi/perf-review-reporting/**`
- `README.md`, `MEMORY.md`, `TODO.md`

## Human approvals

The user approved publishing in chat on 2026-12-31. No live tenant writes or RLS changes were made. Unrelated portal KPI changes (`performance-review-core.v524.js` / components v525.60) and action-tracker edits in the working tree were not part of this delivery.
