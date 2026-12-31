# Run 20261231-101500 — Apply

- **Phase**: Apply
- **Changes**:
  - `PerformanceReviewReporting.html`: portal review selects with fallbacks, rating code normalization, KPI JSON parser/summarizer, portal-style KPI scorecard + summary + attendance pill + extended rating breakdown in the dialog, portal rating pills and KPI mix on cards, CSV columns, team owner/department dropdowns from EmployeeInformation with demo/live switching, demo KPI/attendance data, accessible scroll region and theme-aware rating colors.
  - Synced to `release/daytona-utility-main/PerformanceReviewReporting.html` and `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html`.
  - `tools/check-performance-reporting.mjs`: added 10 checks (CSV portal columns, demo dropdown/scope flow, demo scorecard, demo no errors, live dropdown visible, live team switch fetch, live scorecard, live no errors, stub KPI/attendance data).
- **Metrics**:
  - held-out: 15/15 (100%), +86.7 points over baseline
  - generated round-1: 6/6 (100%)
  - existing check suite: 139/139
- **Validity**: all stubbed (demo + live Dataverse fixtures); no live tenant writes or reads of production rows.
- **Conclusion**: proceed to Review.
