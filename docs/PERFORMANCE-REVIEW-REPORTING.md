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

## Portal alignment (2026-12-31)

The Reporting app is aligned around the current `PerformanceReviewPortal.html` submission without changing any Portal file:

- **Review period labels** use `cr714_reviewperiodstart` (fallback: review date). `This month - <Month YYYY>` is the reviewed month; `Last month` is the previous calendar month. Cards and the dialog show the month label, for example `November 2026`.
- **Portal feedback** fields are selected with fallbacks: `cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan` (fallback `cr714_actionplan`), `cr714_employeevoiceeom`, `cr714_extendedemployeevoice`. EOM/EOQ labels are `Opportunities This Month`, `Ongoing Opportunities`, `Best Practices & Tips`, `SMART Action Plan`, `Employee Voice / Commitment`; annual labels are `Action plan`, `Employee voice`. Duplicate values are removed.
- **Portal context** rows show `cr714_jobtitle`, `cr714_department`, `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`. The app never selects `cr714_fullreview` or `cr714_finalsummary`.
- **Review dialog** adds a `Portal feedback` block (`data-feedback="portal"`) and Portal context rows. `Reviewer comments` stays, with the exact empty text `No reviewer comments are stored on this record.` Empty feedback blocks are not shown.
- **Card snippet, search and CSV `Comments`** use reviewer comments first, else the joined Portal feedback text (escaped and formula-neutralized). The CSV header and the `Completed` / `Follow-up` status filter are unchanged.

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

Current result: **146/146 passed** (139 previous checks plus 7 checks for Portal query/select/display, live period banners, Portal feedback and context, empty comment fallback, feedback search, and CSV `Comments` fallback; includes stubbed live data, axe dark/light, and 390 px mobile).

Synced copies: root `PerformanceReviewReporting.html`, `release/daytona-utility-main/PerformanceReviewReporting.html`, and `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html` (release copies use LF line endings; content matches the root file ignoring CRLF).

## Documentation package

`Documentation/` holds the recorded Portal + Reporting tour: a 40-slide PPTX deck, a captioned video (`demo.mp4`, `demo.webm`), 23 step screenshots, 15 section screenshots with zoom crops, `tour-script.md`, `preview.html`, and a formatted email artifact (not sent). See `Documentation/README.md`.

## Related records

- Delivery record: `docs/delivery/2026-12-31-perf-review-portal-align-docs.md`
- Research decision: `research/perf-review-portal-align/decision.md`
- RSI loop: `rsi/perf-review-portal-align/rounds/1/summary.md`
