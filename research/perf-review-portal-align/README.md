# Research: align Performance Review Reporting with the current Portal contract

- **Status**: see `state.md`.
- **Research item**: Make the Performance Review Reporting app read, label and display the records that `PerformanceReviewPortal.html` (HEAD `0664c236`, portal build `v525.42-completed-review-id`, core `v525.64`) submits to `cr714_employeeperformancereviews`, without changing Portal code.
- **Domain**: Single-file HTML app data contract + Playwright evidence.
- **Intended artifact**: Minimal Reporting changes (`PerformanceReviewReporting.html` and its two release copies), extended checks, proof that Portal files are unchanged, and a combined Documentation guide package.
- **Scope**:
  - Review period semantics (`cr714_reviewperiodstart` is the reviewed month first day; `cr714_reviewdate` is the submission date).
  - Portal EOM/EOQ feedback columns (`cr714_monthlyopportunities`, `cr714_yearlyopportunities`, `cr714_bestpractices`, `cr714_smartplan`, `cr714_employeevoiceeom`).
  - Portal annual feedback columns (`cr714_reviewercomments`, `cr714_actionplan`, `cr714_extendedemployeevoice`).
  - Portal routing/context columns (`cr714_jobtitle`, `cr714_department`, `cr714_managername`, `cr714_seniormanagername`, `cr714_approvalstatus`).
  - Review list fallback selects (400 -> leaner select) to keep older schemas working.
  - Documentation deliverables: Playwright video, PPTX, step/section screenshots, preview, formatted email.
- **Non-goals**: Portal code changes, Dataverse writes, RLS changes, live sign-in, new libraries, new pages.
- **Constraints**: Portal is in active use and must stay untouched. Reporting remains read-only in live mode and demo mode works offline.
- **Risks**: Dataverse 400 on missing columns if a new field is not in the fallback chain; breaking existing fallback/CSV tests; XSS from new narrative text; confusing period labels if demo data keeps old date semantics; large guide media files.
