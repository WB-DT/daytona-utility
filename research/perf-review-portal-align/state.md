# Research state

- **Status**: complete
- **Research item**: Align `PerformanceReviewReporting.html` with the `PerformanceReviewPortal.html` (HEAD `0664c236`) Dataverse contract, and record a Documentation guide package for the two apps.
- **Theme/domain**: Web app data contract, single-file HTML, Playwright evidence.
- **Current best strategy**: **E2** — update Reporting only: period labels from `cr714_reviewperiodstart`, add Portal feedback/context fields to the two richest selects with ordered fallbacks, show Portal feedback/context in dialog and fallback in card/search/CSV, align demo data. Keep Portal files untouched.
- **Completed runs**:
  - `runs/20261231-195500-spec/plan.md` — spec.
  - `runs/20261231-195800-baseline/{field_diff.py,results.md,raw-field-diff.txt}` — baseline (missing fields + period shift).
  - `runs/20261231-200100-explore/results.md` — constraints and test contracts.
  - `runs/20261231-200300-compare/results.md` — E1/E2/E3 comparison.
  - `decision.md` — E2 selected.
  - `runs/20261231-200500-apply/results.md` — applied in Reporting + checks + RSI.
  - `runs/20261231-200700-review/results.md` — final verification and Documentation package.
- **Evidence summary**: Portal core `v525.64` writes review period as `YYYY-MM-01` in `cr714_reviewperiodstart` and uses the review-period month as "This month" and the previous month as "Last month" in the Page 3 scorecard/DOCX; it also writes EOM/EOQ and annual feedback/context columns. Reporting now selects and displays them (never `cr714_fullreview`/`cr714_finalsummary`). RSI held-out improved 1/6 → 6/6; generated 3/3; Reporting checks 146/146; Portal suite 29 passed; Portal diff empty. Guide captured into `Documentation/` (23 steps, 15 sections, 40-slide PPTX, 1500×950 219.76 s video, screenshots, preview, email HTML/EML).
- **Open questions**: none for this scope. Residual: previous-month KPI rating is not stored by Portal (known limit); live tenant was stubbed.
- **Next phase**: none — closed; user review of `Documentation/` and separate approval for any publish/email send.
