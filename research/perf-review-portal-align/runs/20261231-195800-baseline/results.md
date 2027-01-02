# Baseline — Reporting vs current Portal contract

- **Phase**: baseline
- **Strategy**: Current published Reporting app (`a1a8fbdc`) measured against the Portal submission contract (HEAD `0664c236`).
- **Evidence set**:
  - `performance-review-core.v524.js` `__legacyV439SubmitReview` payload object + `buildCompleteDataverseFieldPayload` + `buildDataverseKpiPayload`.
  - `PerformanceReviewReporting.html` `REVIEW_SELECTS` and live normalizer.
  - Existing checks: `node tools/check-performance-reporting.mjs` baseline.
- **Environment**: Windows, Node v24.19.0, Bun 1.4.2, Python 3.13, date 2026-12-31.
- **Methods**: `python research/perf-review-portal-align/runs/20261231-195800-baseline/field_diff.py`; static inspection of Portal `collect()` / `scorecardCard()` / `previousPeriod()`; existing check run.
- **Metrics**:
  - Existing Reporting checks: **139/139 passed**.
  - Portal Playwright suite: **exit 0** (all tests passed).
  - Portal review contract fields missing from Reporting `REVIEW_SELECTS`: **8** — `cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan`, `cr714_employeevoiceeom`, `cr714_reviewercomments` (selected already), `cr714_actionplan`, `cr714_extendedemployeevoice`, plus `cr714_approvalstatus`.
  - Portal period semantics mismatch: Portal `scorecardCard(data.rows, data.period)` uses `review-period` month as "This month" and `previousPeriod(period)` as "Last month". Reporting `kpiPeriodLabels(r)` uses `r.date` (submission date) as This month and `r.periodStart` as Last month. Real submission example: `review-period` = November 2026 -> `cr714_reviewperiodstart` = 2026-11-01, `review-date` = 2026-12-31. Portal shows Last month - October 2026 / This month - November 2026. Reporting shows Last month - November 2026 / This month - December 2026.
  - Portal contract context fields not surfaced by Reporting: `cr714_jobtitle`, `cr714_department` (review record), `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`.
- **Validity**: Static extraction is deterministic. Report selects for other tables excluded by contract set.
- **Comparison**: Baseline for `research/perf-review-portal-align`; prior `research/perf-review-reporting` covered only display of ratings/KPIs/dropdowns, not Portal narrative fields or period semantics.
- **Conclusion**: Baseline shows two real integration gaps (missing feedback/context fields; shifted period labels). Proceed to targeted changes in Reporting only.
