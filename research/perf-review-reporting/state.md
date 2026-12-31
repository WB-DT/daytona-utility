# Research state

- **Status**: closed
- **Research item**: How should `PerformanceReviewReporting.html` display the results submitted by `PerformanceReviewPortal.html` and let a tester switch teams from `cr714_employeeinformation1s`?
- **Theme/domain**: Web app data display + test controls (single-file HTML, Playwright evidence).
- **Current best strategy**: Additive data contract + portal-style scorecard + EmployeeInformation team owner/department dropdowns.
- **Completed runs**:
  - `20261231-090000-spec`: inputs, criteria, edge cases and validation defined.
  - `20261231-091500-baseline`: baseline measured — frozen held-out 2/15 (13.3%), existing check 129/129.
  - `20261231-093000-explore`: portal schema and EmployeeInformation team field inventory verified; 3 candidate approaches tested on paper/prototype.
  - `20261231-094500-compare`: comparison matrix across fidelity, risk, accessibility, regression risk, effort; portal-style additive display wins.
  - `20261231-095500-decide`: `decision.md` written.
  - `20261231-101500-apply`: app and check script updated; held-out 15/15, generated 6/6, check 139/139.
  - `20261231-102500-review`: final re-run held-out 15/15, generated 6/6, existing check 139/139, release copies byte-identical ignoring CRLF.
- **Evidence summary**: Baseline 2/15 → 15/15 held-out; portal KPI fields, rating codes, attendance and extended ratings now selected/parsed/displayed; 60 unique team leads and 15 demo departments available in dropdowns; live team switch fetches that team's reviews/actions; no page errors or axe violations.
- **Open questions**: none for this scope. Live tenant read of real reviews not exercised in this session (stubbed Dataverse only); publish not requested.
- **Next phase**: none (closed). Follow-up if wanted: publish and verify on GitHub Pages, and/or install Software Factory for future deliveries.
