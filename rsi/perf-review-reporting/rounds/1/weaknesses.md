# Round 1 weaknesses

Resolved from baseline:

- **W1** Portal KPI scorecard — added `pr-kpi-*` table renderer, portal periods/colors, rating arrows/codes, summary counts, `cr714_kpi1..8` selects, demo KPI rows.
- **W2** KPI parsing and safety — `parseKpiFields`/`normalizeKpiList` skip malformed rows; all KPI text escaped; empty value with rating still shows code.
- **W3** Attendance/extended ratings/codes — `ratingFromValue` accepts `EE/ME/BE`, added attendance pill/field, 11 extended rating columns and dialog breakdown.
- **W4** Team dropdowns — `#team-owner-filter` and `#team-dept-filter` from EmployeeInformation via `resolveScope`, demo and live with live team fetch.
- **W5** CSV columns — appended `Attendance Rating,KPI Results,Exceeds,Meets,Below` with per-cell formula neutralization.

Open weaknesses: **none** in the frozen held-out set or targeted generated set.

Residual limits (not failures):

- Stored KPI JSON holds only the current rating, so the Last month row shows values without ratings.
- Live tenant data was stubbed in tests; no production read/write was performed.
- The `team-owner-filter` exposes every team lead in the loaded roster; table permissions remain the access control.
