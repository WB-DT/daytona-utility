# Run 20261231-090000 — Specify

- **Phase**: Specify
- **Question**: What must the reporting app show so the portal's submitted results are displayed properly, and what team controls are needed for testing?
- **Inputs**:
  - `git show origin/main:PerformanceReviewPortal.html` (content identical to local root portal except local query bump 525.58).
  - `performance-review-core.v524.js` submission and scorecard builders.
  - `PerformanceReviewReporting.html` (root; release copies identical ignoring CRLF).
  - `tools/check-performance-reporting.mjs` (129 baseline checks).
- **Outputs / criteria**:
  1. Live review dialog shows KPI scorecard: 2 period banners (`Last month - Month YYYY`, `This month - Month YYYY`, color `#9C0006`), header row(s) of KPI names, values with `(EE)/(ME)/(BE)` codes, and `EXCEEDS / MEETS / BELOW` counts.
  2. Overall ratings stored as `EE`/`ME`/`BE`, words, or numbers produce consistent labels/rating mix/follow-up counts.
  3. Attendance rating and extended annual rating columns display in the dialog.
  4. Malformed KPI JSON is skipped; KPI text is escaped (XSS safe); empty value with rating still shows the code.
  5. Team owner and department dropdowns from `cr714_employeeinformation1s` work in demo and live; default scope unchanged; `#demo-manager-wrap` hidden in live.
  6. CSV keeps existing prefix + adds attendance/KPI columns with formula neutralization.
  7. No page/console errors, axe 0 violations, 390 px no overflow, 129 existing checks still pass.
- **Evidence sets**: `rsi/perf-review-reporting/data/heldout.jsonl` (15 frozen cases), `data/generated/round-1.jsonl` (6 targeted cases), existing check script.
- **Reproducibility**: Node 24.19, Playwright 1.65.2 Chromium headless on Windows; no live Dataverse calls; all network stubbed.
