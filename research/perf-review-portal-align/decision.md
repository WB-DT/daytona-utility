# Decision — align Reporting with the current Portal contract

## Selected approach

**E2**: update `PerformanceReviewReporting.html` only, then sync the two release copies.

1. **Period semantics (match Portal)**
   - `kpiPeriodLabels(r)`: `This month - <Month YYYY>` uses `cr714_reviewperiodstart` when present, else the review date. `Last month - <Month YYYY>` uses the calendar month before that month.
   - Demo reviews: set `periodStart` to the first day of the reviewed month (same month basis as Portal `review-period` -> `YYYY-MM-01`), instead of date-minus-days.
   - Review card/dialog: label the review period by month (`November 2026`) and keep period start data available; fallback to `—` when missing.
2. **Portal fields with ordered fallbacks**
   - Add to the richest `REVIEW_SELECTS` entry: `cr714_jobtitle`, `cr714_department`, `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`, `cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan`, `cr714_actionplan`, `cr714_employeevoiceeom`, `cr714_extendedemployeevoice`. Put narrative/context in the second select too (`cr714_actionplan`/`cr714_extendedemployeevoice` may be absent on older schema; keep existing fallbacks after it).
   - Normalize live review into `feedback` (label + value pairs) and context fields (`jobTitle`, `managerName`, `seniorManagerName`, `approvalStatus`, review record `department` fallback).
3. **Display**
   - Review dialog: keep existing "Reviewer comments" box; add a **Portal feedback** section with portal labels (Opportunities This Month, Ongoing Opportunities, Best Practices & Tips, SMART Action Plan / Action Plan, Employee Voice / Commitment, Reviewer comments if not already shown), plus **Job title / Manager / Senior manager / Portal approval status** detail rows when present.
   - Card snippet, search haystack and CSV `Comments` use reviewer comments, else joined Portal feedback text (still escaped/neutralized).
   - Do not change status values or CSV columns.
4. **Tests / RSI**
   - Extend `tools/check-performance-reporting.mjs` with live and demo checks for period months, Portal feedback/context display, escaping, narrative search/CSV, and select fallbacks.
   - New RSI item `rsi/perf-review-portal-align/` with a frozen held-out set (baseline before fix), then fix and round 1 + generated cases.
5. **Documentation package**
   - Combined Portal -> Reporting guide captured with `tools/guide_deck.mjs` into `Documentation/` (video WebM/MP4, PPTX with notes, step/section screenshots, preview, formatted email HTML/EML, Playwright logs, README). Update `guide/performance-review/guide.json` capture config.
   - Portal files untouched; `git diff` for Portal files must stay empty.

## Why it won

- Baseline showed 8 Portal feedback columns missing and a real period mislabel for reviews submitted after the reviewed month. E2 fixes both at low risk and keeps the existing status filter, CSV header and select fallback contract.
- Existing checks and the frozen RSI held-out set use regex period assertions, so E2 can pass without weakening any check.

## Rejected approaches

- **E1**: period fix only; EOM/EOQ reviews would still show empty comments even though Portal stored five feedback fields.
- **E3**: adding an approval status to the status filter; changes the filter contract and tests for no Portal requirement. The approval state is shown as read-only detail instead.
- Reading `cr714_fullreview`/`cr714_finalsummary` on every review list query: heavy memo/HTML columns not needed for the reporting workspace; Portal itself owns the full document preview.

## Requirements

- Fallback selects remain ordered richest -> leanest; missing new columns must not break live load.
- All Portal text escaped; no HTML injection from narrative/comments.
- Period banner text matches `/^Last month - [A-Z][a-z]+ \d{4}$/` and `/^This month - [A-Z][a-z]+ \d{4}$/`; colors unchanged.
- No Portal file diff from HEAD; no Dataverse writes; no publish/email send without a new request.
- Documentation guide evidence: every step/section slide has picture+text+notes, section zooms show the named control, video matches steps, formatted email exists.

## Evidence summary

- Baseline: `node tools/check-performance-reporting.mjs` 139/139; Portal Playwright suite exit 0; `field_diff.py` found missing Portal feedback/context fields and period shift (review date vs review period).
- Portal code: `collect()` uses `period = selectedText('review-period')`; `scorecardCard`/`scorecardTable` show `Last month - previousPeriod(period)` and `This month - period`. `__legacyV439SubmitReview` maps `cr714_reviewperiodstart` to `YYYY-MM-01` and writes the feedback/context columns listed above.
- Existing assertions: period label regex only; CSV suffix exact; status filter Completed/Follow-up.

## Application scope

- `PerformanceReviewReporting.html`
- `release/daytona-utility-main/PerformanceReviewReporting.html`
- `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html` (gitignored local package copy)
- `tools/check-performance-reporting.mjs`
- `rsi/perf-review-portal-align/**`, `research/perf-review-portal-align/**`
- `guide/performance-review/guide.json`, `Documentation/**`, relevant docs (`docs/PERFORMANCE-REVIEW-REPORTING.md`, delivery record)

## Risks

- Real tenant reviews were not read; live stubs mirror the Portal payload fields. Fallback selects protect older schemas.
- Previous-month KPI rating is still not stored by Portal (known limit).
- Guide capture depends on Portal demo/staging and Reporting demo fixtures; steps must be rechecked if UI changes.

## Exceptions

- No Software Factory install (no `factory/factory.yaml` in repo); stage record lives in `docs/delivery/`.
- Formatted email is written as an HTML/EML artifact in `Documentation/`; no email send because no recipient/send request was given.
