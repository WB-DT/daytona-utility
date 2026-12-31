# Decision

## Selected approach

Additive portal-style result display and EmployeeInformation team dropdowns in `PerformanceReviewReporting.html`:

1. **Data contract**: add portal fields to `REVIEW_SELECTS` (richest first, then fallbacks ending in the original selects): `cr714_attendancerating`, `cr714_kpi1..8`, all 11 extended rating columns. Parse KPI JSON defensively (skip malformed rows).
2. **Normalization**: extend `ratingFromValue` to accept portal codes `EE`/`ME`/`BE` and words; map rating keys to portal labels/codes; compute KPI summary counts.
3. **Display**: review card shows portal rating pill (`EE · Exceeds Expectations`), attendance in meta, KPI rating mix; review dialog adds Attendance rating pill, a portal-style KPI scorecard (`Last month - Month YYYY` / `This month - Month YYYY` banners in `#9C0006` on `#FDECEC`, uppercase KPI header rows, colored/arrowed `(CODE)` cells, `EXCEEDS / MEETS / BELOW` strip), and an extended rating breakdown; CSV export keeps the 10-column prefix and appends `Attendance Rating`, `KPI Results`, `Exceeds`, `Meets`, `Below`.
4. **Dropdowns**: scope bar adds `#team-owner-filter` (unique team leads from EmployeeInformation `managerassigned` / `supervisors` / `srmanager` / `goldstar`, labelled with role and team count) and `#team-dept-filter` (departments in the selected owner's scope). Demo and live both populate from the loaded roster; live switching fetches that team's reviews and actions. Default scope stays the signed-in user / demo persona, and `#demo-manager-wrap` stays hidden in live.
5. **Demo data**: extend demo reviews with 8 portal-format KPI rows (each review includes EE, ME, BE) and an attendance rating while keeping numeric overall ratings and the 6-category rating breakdown.

## Why it won

- Baseline evaluation against the frozen portal-derived rubric: 2/15 (13.3%). The selected approach reached 15/15 on held-out and 6/6 on generated cases, with `node tools/check-performance-reporting.mjs` at 139/139 (129 original + 10 new) and axe dark/light clean.
- It preserves the existing Manager Console scope rules and demo expectations while making all team leads (60 in demo) testable, including people outside the original 8 personas.

## Rejected approaches

- Summary-only KPI counts: does not display per-KPI results, period context, or rating codes.
- Portal iframe/renderer reuse: conflicts with single-file CSP, local demo, and no external script requirement; far larger diff.

## Requirements

- Fallback selects remain for Dataverse deployments without the new columns.
- Malformed KPI JSON is skipped without a page error; KPI names/values/comments are escaped (no HTML/script injection).
- KPI scroll region is keyboard focusable; rating colors meet contrast in dark and light themes; no horizontal page overflow at 390 px.
- Overall follow-up status is still driven by overall rating only; attendance below does not create a follow-up.
- CSV neutralizes formula cells for all cells, including new columns.

## Evidence summary

- Portal schema: `performance-review-core.v524.js` `buildCompleteDataverseFieldPayload`, `buildDataverseKpiPayload`, `__legacyV439SubmitReview`; scorecard structure in `scorecardCard`; portal test assertions `tests/performance-review-portal.spec.js` (period banner color `9C0006`, arrows/ratings, summary counters).
- EmployeeInformation fields: `cr714_department`/`cr714_departmentname`, `cr714_managerassigned`, `cr714_supervisors`, `cr714_srmanager`, `cr714_goldstar(s)`; demo roster 143 employees, 15 departments, 60 unique team leads.
- Metrics: baseline 2/15 (13.3%) → 15/15 (100%) held-out; generated 6/6; check 139/139; existing check baseline 129/129.

## Application scope

- `PerformanceReviewReporting.html`, `release/daytona-utility-main/PerformanceReviewReporting.html`, `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html`.
- `tools/check-performance-reporting.mjs` (10 new checks).
- Evidence/records under `research/perf-review-reporting/`, `rsi/perf-review-reporting/`, `docs/delivery/`, `docs/PERFORMANCE-REVIEW-REPORTING.md`.

## Required validation

- RSI judge held-out (15 cases) and generated (6 cases) on the final root app.
- `node tools/check-performance-reporting.mjs` against the release copy (includes demo, stubbed live, edge, axe dark/light, 390 px mobile).
- Release copies match root content ignoring CRLF.

## Risks

- Real tenant reviews were not read in this session (stubbed Dataverse only); the rich select falls back if columns are missing.
- Stored `cr714_kpi*` JSON has no previous rating, so the Last month row shows values without ratings; if the portal later stores previous ratings, `normalizeKpiList` already accepts `previousRating`.
- Live team switching exposes every team lead present in the loaded roster; Dataverse table permissions remain the access control.

## Exceptions

- No Software Factory install: the repo has no `factory/factory.yaml`; installing would add CI/CODEOWNERS/branch workflow changes not requested. The factory's eight-stage delivery checklist is recorded in `docs/delivery/2026-12-31-perf-review-reporting.md`.
- No live publish; kept local.
