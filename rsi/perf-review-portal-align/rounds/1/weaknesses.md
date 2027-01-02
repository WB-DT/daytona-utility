# Round 1 weaknesses

Resolved from baseline:

- **W1 Period labels** — `kpiPeriodLabels` now derives `This month - <Month YYYY>` from `cr714_reviewperiodstart` (fallback review date) and `Last month` from the previous calendar month; cards/dialogs show the reviewed month (`reviewPeriodText`).
- **W2 Portal feedback fields** — added the EOM/EOQ and annual feedback/context columns to the two richest `REVIEW_SELECTS` (ordered fallbacks unchanged), never selecting `cr714_fullreview` or `cr714_finalsummary`.
- **W3 Portal feedback dialog** — Review dialog adds `Portal feedback` (`data-feedback="portal"`), Portal context rows (`Job title`, `Department`, `Manager`, `Senior manager`, `Portal approval status`), and keeps the explicit empty Reviewer comments message; empty feedback adds no section.
- **W4 Search and CSV fallback** — cards/search/CSV use reviewer comments else joined Portal feedback text; all values escaped and CSV formula neutralized; header and status filter contract unchanged.
- **W5 Demo consistency** — demo reviews use first-of-month `periodStart` and include Portal context/feedback so the guide and demo screens show the same month and feedback labels as live records.

Open weaknesses: **none** in the frozen held-out set or targeted generated set.

Residual limits (not failures):

- Previous-month KPI rating is still not stored by the Portal payload (value only).
- Live tenant data was stubbed in tests; no production read/write was performed.
- The Portal has no direct link to Reporting; the guide navigates to the same static-site Reporting page by URL.
