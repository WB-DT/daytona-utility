# Spec — Reporting aligned to the current Portal contract

## Inputs

- `PerformanceReviewPortal.html` + `performance-review-core.v524.js` (HEAD `0664c236`, portal build `v525.42`, core `v525.64`).
- `PerformanceReviewReporting.html` (published commit `a1a8fbdc`, live copy `release/daytona-utility-main/PerformanceReviewReporting.html`).
- Portal submission code: `__legacyV439SubmitReview`, `buildCompleteDataverseFieldPayload`, `buildDataverseKpiPayload`.
- Portal Page 3 preview/DOCX: `collect()`, `scorecardCard()`, `scorecardTable()`, `previousPeriod()`.

## Outputs

1. Reporting reads Portal review fields with ordered select fallbacks (400 -> leaner select).
2. Review dialog shows Portal context and narrative feedback; period banners match Portal semantics.
3. Checks: `node tools/check-performance-reporting.mjs` stays green and gains checks for the new behavior; `tests/performance-review-portal.spec.js` stays green.
4. RSI loop in `rsi/perf-review-portal-align/`: frozen held-out before baseline, baseline -> fix -> round 1.
5. Documentation package in `Documentation/`: combined Portal -> Reporting guide (video WebM/MP4, PPTX deck with notes, step/section screenshots, preview, formatted email HTML/EML, Playwright test log).

## Success criteria

- Live stub EOM review with `cr714_reviewperiodstart` = 2026-11-01 and `cr714_reviewdate` = 2026-12-31 shows `Last month - October 2026` and `This month - November 2026`.
- EOM/EOQ feedback fields (`cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan`, `cr714_employeevoiceeom`), annual feedback fields (`cr714_actionplan`, `cr714_extendedemployeevoice`, existing `cr714_reviewercomments`), and context (`cr714_jobtitle`, `cr714_department`, `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`) display when present and never inject HTML.
- Review search and CSV Comments include narrative feedback when reviewer comments are empty.
- Every richest select has a fallback that still contains the original base fields; missing new columns cannot break live load.
- Portal files (`PerformanceReviewPortal.html`, `index.html`, `performance-review-*.js`, `performance-review-portal.v524.css`) have no diff from HEAD.
- Documentation guide capture completes; every step/section screenshot exists; PPTX opens with picture/text/notes on every content slide; video plays; formatted email file exists.

## Validation

- `node tools/check-performance-reporting.mjs` (existing 139 + new checks).
- `bun x playwright test tests/performance-review-portal.spec.js --reporter=line`.
- `node rsi/perf-review-portal-align/judge.mjs` on frozen held-out and generated cases.
- `python ...` guide builder; deck inspection (python-pptx readback).
- `git diff --name-only -- <portal files>` must be empty.

## Edge cases / failure modes

- Dataverse returns HTTP 400 for a select with an unknown column: loop must drop to next select.
- Narrative fields may contain `<script>`/`<img onerror>` text: must render literally.
- Review has periodStart but no review date: labels still derive from periodStart.
- Review has review date but no periodStart: fallback to review date month as This month and previous month as Last month.
- Missing review type: existing fallback label kept.
- Long narrative text: dialog scrolls in its own body, no horizontal overflow at 390 px.
