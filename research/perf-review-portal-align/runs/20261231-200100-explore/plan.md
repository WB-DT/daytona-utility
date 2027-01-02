# Explore — period labels + Portal feedback fields

- **Phase**: explore
- **Question**: Can Reporting adopt the Portal's period labels and show Portal narrative/context fields without breaking existing demo, live, CSV, a11y or fallback behavior?
- **Strategies tested**:
  - **E1 (period fix only)**: change `kpiPeriodLabels` to use `periodStart` as This month and the previous month as Last month; keep all other fields.
  - **E2 (period fix + Portal fields)**: E1 plus add Portal narrative/context columns to `REVIEW_SELECTS` with ordered fallbacks, parse them into the review model, show a "Portal feedback" section and context rows in the review dialog, include narrative in search and CSV Comments fallback.
  - **E3 (E2 + new status)**: also add `Ready for Employee Approval` as a third status/filter value.
- **Method**: Check every existing test/judge assertion that mentions period labels, review select fallbacks, status filter, CSV header, search and dialog content; inspect Portal payload order for select fallback safety.
- **Win/loss criteria**:
  - Win: no existing assertion depends on the old shifted month mapping; new fields fit the existing select fallback chain; status filter contract untouched.
  - Lose: any check requires a specific old month or a status change; or a rich select has no safe fallback.
