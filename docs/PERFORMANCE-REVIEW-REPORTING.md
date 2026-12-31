# Performance Review Reporting

`PerformanceReviewReporting.html` is the manager reporting workspace. It reads the same Dataverse tables as the Performance Review Portal (`cr714_employeeinformation1s`, `cr714_employeeperformancereviews`, `cr714_dt_act_fctbls`) and works in demo mode (143 fictional employees) or live mode (MSAL sign-in, read-only).

## Scope controls

The scope bar has:

- **Team owner** — every unique team lead found in the loaded EmployeeInformation roster (manager, supervisor, senior manager, or gold star), shown with role and team size, for example `Indigo Kelp · SR Manager (23)`.
- **Department** — the departments present in the selected team owner's scope; choosing one narrows members, reviews, timeline counts and Zenith rows.
- **Demo person** — the original 8-persona picker, visible only in demo mode.
- **Default scope** — in live mode the option name is `Default scope (<signed-in name>)` and returns to the signed-in user's own team.

Switching team owner in live mode fetches that team's reviews and actions. Dataverse table permissions still decide what the signed-in account can read.

## Portal results shown

The reporting app reads the portal's fields with fallbacks so older Dataverse schemas still work:

- Overall, attendance, and 11 extended annual ratings: `exceeds` / `meets` / `below`, portal codes `EE` / `ME` / `BE`, words, or numeric values.
- `cr714_kpi1..8`: JSON `{ name, value, rating, previous }`. Malformed rows are skipped; empty values with a rating still show the rating code.
- `cr714_reviewercomments`, reviewer, review date, period start, review type (`eom` / `eoq` / `annual`), and the file name.

Review cards show the overall pill (for example `EE · Exceeds Expectations`), attendance, and a KPI rating mix. The review dialog shows:

- **KPI scorecard** — two period blocks (`Last month - Month YYYY`, `This month - Month YYYY`) with red banner text `#9C0006`, uppercase KPI header rows, value lines with arrows and rating codes (`▲(EE)`, `►(ME)`, `▼(BE)`), and an `EXCEEDS / MEETS / BELOW` summary strip. The table scrolls horizontally inside a keyboard-focusable region.
- **Attendance rating** pill and **extended rating breakdown** for annual reviews.
- The existing rating breakdown for numeric reviews.

Stored KPI JSON holds only the current rating per KPI; `previous` is a value. The Last month row shows values without rating codes unless a previous rating is present.

## CSV export

Keeps the original columns (`Employee, Review Date, Review Type, Status, Overall Rating, Reviewer, Period Start, Department, File, Comments`) and appends `Attendance Rating, KPI Results, Exceeds, Meets, Below`. Every cell is formula-neutralized (`=`, `+`, `-`, `@`, tab, CR prefixes get `'`).

## Demo data and validation

Demo reviews include portal-style KPI rows (each includes `EE`, `ME`, and `BE`), attendance ratings, and overall numeric ratings. The review dialog also works with empty KPI data (shows "No KPI results were recorded for this review").

Check the app with:

```bash
node tools/check-performance-reporting.mjs
```

Current result: **139/139 passed** (129 original checks plus 10 checks for team dropdowns, scorecard, attendance/KPI CSV columns, and live team switching; includes stubbed live data, axe dark/light, and 390 px mobile).

Synced copies: root `PerformanceReviewReporting.html`, `release/daytona-utility-main/PerformanceReviewReporting.html`, and `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html` (release copies use LF line endings; content matches the root file ignoring CRLF).
