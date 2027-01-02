# Explore results

- **Phase**: explore
- **Evidence set**:
  - `tools/check-performance-reporting.mjs` (existing checks, lines around scorecard labels, CSV, status filter).
  - `rsi/perf-review-reporting/data/heldout.jsonl` (15 cases) and `rsi/perf-review-reporting/judge.mjs` scenario assertions.
  - `PerformanceReviewReporting.html` `kpiPeriodLabels`, `REVIEW_SELECTS`, `normalizeLiveReview`, `openReviewDialog`, `exportReviews`.
  - `performance-review-core.v524.js` payload order and scorecard code.
- **Metrics**:
  - Existing period assertions use regex only: `/^(Last|This) month - [A-Z][a-z]+ \d{4}$/` (check script) and same regex in judge H01. No test pins the old month value.
  - Existing drop-down lists/status filters: `review-status-filter` options are `Completed`, `Follow-up`; tests select `Follow-up`. Adding a new value would change the contract and is not required.
  - CSV header test asserts exact suffix `,Attendance Rating,KPI Results,Exceeds,Meets,Below`; do not add a column. Narrative can fill the existing `Comments` cell when `cr714_reviewercomments` is empty.
  - `REVIEW_SELECTS` already has 7 ordered fallbacks; adding new fields to the richest two selects and keeping the remaining fallbacks unchanged preserves the 400 downgrade path.
  - E1 alone leaves EOM/EOQ reviews with empty comments in Reporting because Portal stores those in five separate columns.
  - E2 is additive: fields are read with `fv()` and escaped with `esc()`; narrative falls back to `reviewercomments`.
  - E3 changes the existing status filter contract and adds risk with no Portal requirement.
- **Validity**: Existing tests cover the exact risks: XSS escaping, 400 fallback (check script live request), CSV formula neutralization, scorecard colors/labels and 390 px mobile.
- **Conclusion**: E2 wins. E1 insufficient; E3 rejected. Proceed to compare/decide.
