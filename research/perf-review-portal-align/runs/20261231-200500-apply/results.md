# Apply results — E2 Reporting alignment

- **Phase**: apply
- **Changes in `PerformanceReviewReporting.html` (synced to both release copies; release copies LF, root CRLF)**:
  - Added `cr714_jobtitle`, `cr714_department`, `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`, `cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan`, `cr714_actionplan`, `cr714_employeevoiceeom`, `cr714_extendedemployeevoice` to the two richest `REVIEW_SELECTS`; ordered fallback tails unchanged; no `cr714_fullreview`/`cr714_finalsummary`.
  - `reviewPeriodText` + `kpiPeriodLabels`: This month uses `cr714_reviewperiodstart` else review date; Last month is previous calendar month; cards/dialog show month label.
  - `portalReviewText` / `portalFeedbackItems`: non-GUID text, EOM/EOQ and annual labels, value dedupe, `smartplan` fallback to `actionplan`.
  - `normalizeLiveReview` adds `jobTitle`, `department` (Portal field fallback), `managerName`, `seniorManagerName`, `approvalStatus`, `feedback`, `summaryText` (comments else joined feedback).
  - Dialog adds `Portal feedback` (`data-feedback="portal"`), Portal context rows (`Job title`, `Department`, `Manager`, `Senior manager`, `Portal approval status`), keeps `Reviewer comments` with explicit empty message and omits feedback section when empty; CSS `.portal-feedback`.
  - Card snippet, search haystack and CSV `Comments` use `summaryText`; values escaped/neutralized; CSV header and status filter unchanged.
  - Demo: first-of-month `periodStart`, Portal context/feedback fields and `summaryText`.
- **Tests**: `tools/check-performance-reporting.mjs` extended by 6 checks (static query contract/select contract/Portal display; live period banners, Portal feedback/context + empty comment fallback, feedback search + CSV fallback) → **146/146 passed**.
- **RSI**: new `rsi/perf-review-portal-align/` judge, frozen held-out (6), generated round 1 (3): baseline 1/6 → round 1 **6/6** held-out, **3/3** generated.
- **Portal**: untouched; `git diff --name-only -- PerformanceReviewPortal.html index.html performance-review-*.js` empty; Portal Playwright suite **29 passed**.
- **Docs/package**: combined Portal → Reporting guide captured in `Documentation/`; deck 40 slides; video 1500×950 219.76 s; formatted email HTML/EML generated as local artifact only.
