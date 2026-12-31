# Run 20261231-093000 — Explore

- **Phase**: Explore
- **Strategy**: Inspect the portal's Dataverse submission shape and EmployeeInformation fields; map each result element to a reporting-app change.
- **Evidence**:
  - `performance-review-core.v524.js` ~3300–3380 (`buildCompleteDataverseFieldPayload`, `collectCurrentFormKpis`, `buildDataverseKpiPayload`): KPI fields `cr714_kpi1..8` store JSON `{name, value, rating, previous}` where `rating` is `EE`/`ME`/`BE`/empty; overall/attendance/extended ratings store `exceeds`/`meets`/`below`; comments in `cr714_reviewercomments`; file in `cr714_downloadedreviewcopy`.
  - `scorecardCard` ~11690: two period blocks (`Last month - Month YYYY`, `This month - Month YYYY`), banner text color `#9C0006`, header row per period, data row with unrated span or colored value + arrow + `(CODE)`.
  - `PerformanceReviewReporting.html`: `REVIEW_SELECTS` only includes overall/comments/file; `normalizeLiveReview` sets `ratings: {}`; `ratingFromValue` lacks code mapping; no attendance/extended fields; `buildDemoReviews` has numeric overall + 6 categories only; scope is `#demo-manager` (8 personas) or signed-in identity.
  - `cr714_employeeinformation1s` roster fields in `ROSTER_SELECT`: `cr714_managerassigned`, `cr714_supervisors`, `cr714_srmanager`, `cr714_goldstar(s)`, `cr714_department`, `cr714_departmentname`, `cr714_location`, `cr714_title`, `cr714_status`.
  - Demo roster: 143 employees, 15 departments, 60 unique team leads (`resolveScope` counts: Devon Ingram Manager 8, Clover Upton 4, Indigo Kelp SR Manager 23, Finley Wynn SR Manager 46, Harper Drift Manager 7, Dune Pryor Supervisor 2).
- **Finding**: Only the current rating is stored per KPI row; `previous` is a value. Last-month cells therefore show values without ratings.
- **Conclusion**: feasible with an additive change; no portal change needed.
