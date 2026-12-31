# Research — Performance Review Reporting matches portal results

## Research item

How should `PerformanceReviewReporting.html` display the results that `PerformanceReviewPortal.html` (origin/main of WB-DT/daytona-utility) writes to `cr714_employeeperformancereviews`, and how should a tester switch teams using `cr714_employeeinformation1s`?

## Theme / domain / output

- Domain: single-file manager reporting web app (HTML/CSS/JS, Dataverse OData read-only, MSAL sign-in, CSP, demo mode).
- Audience: managers who review team performance and testers who need to inspect any team.
- Final output: updated `PerformanceReviewReporting.html` (root + two release copies), extended `tools/check-performance-reporting.mjs`, RSI evidence, and this decision record.

## Context

- Portal (origin/main, 2026-12-31) submits: `cr714_overallrating` and `cr714_attendancerating` (`exceeds` / `meets` / `below`), `cr714_kpi1..8` JSON `{name, value, rating, previous}` (KPI rating codes `EE` / `ME` / `BE` or empty), eleven extended rating columns (`cr714_jobknowledgerating` … `cr714_growthrating`), `cr714_reviewercomments`, and the final `.docx` attachment `cr714_downloadedreviewcopy`.
- Portal Step 3 preview/Word scorecard: red period banners `Last month - Month YYYY` / `This month - Month YYYY` (`#9C0006` text), uppercase KPI columns, colored value lines with short arrows (`▲` EE, `►` ME, `▼` BE) and `(CODE)`, plus `EXCEEDS / MEETS / BELOW` counters.
- Reporting app currently reads only `cr714_overallrating`, `cr714_reviewercomments`, file name, reviewer, date, type, period start; it ignores KPI payloads, attendance, and extended ratings. Its only scope control is the 8-persona `#demo-manager` list; live scope is fixed to the signed-in identity.

## Scope

- In scope: result display in review cards, review dialog, and CSV export; EmployeeInformation-based team owner and department dropdowns in demo and live; regression checks.
- Non-goals: no changes to `PerformanceReviewPortal.html` or its core JS; no Dataverse writes; no publishing/deploy; no full Software Factory installation (the repo has no `factory/factory.yaml`; factory stage discipline is recorded separately in `docs/delivery/`).

## Risks and constraints

- Dataverse deployments may lack new columns → keep ordered fallback selects (400 → next select).
- Untrusted Dataverse text → escape every KPI name/value/comment; CSV formula neutralization retained.
- Dark/light contrast and 390 px overflow → portal colors in light theme, accessible variants in dark theme; scroll wrapper with keyboard focus.
- Existing 129 checks and demo behaviors (Devon team 8, personas, `/ 5` average KPI) must not regress.
- The stored KPI JSON has only the current rating per KPI (`previous` is a value, not a rating), so the Last month row cannot show a rating unless one is supplied.
