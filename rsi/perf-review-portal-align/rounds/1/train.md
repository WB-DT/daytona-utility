# RSI training notes — Portal alignment

- Keep ordered Dataverse `$select` fallbacks: add new feedback/context columns only to the richest two entries and never select memo HTML fields (`cr714_fullreview`, `cr714_finalsummary`) for list queries.
- The Portal stores the reviewed month in `cr714_reviewperiodstart` (`YYYY-MM-01`) and the submission date in `cr714_reviewdate`; derive both KPI period labels from the review-period month.
- Deduplicate Portal feedback by value because `cr714_smartplan` and `cr714_actionplan` can carry the same text.
- Escape all Portal narrative/context text in cards, dialogs, search and CSV; reuse the existing summary fallback rather than adding CSV columns.
- Keep demo data on the same month/feedback shape as the Portal so the guide and demo views explain live behavior.
- Test harness lesson: `innerText` applies CSS `text-transform`; match labels case-insensitively or read DOM text when CSS uppercases headings.
- For the guide, capture Portal sections immediately after the Portal steps (`afterStep: 15`) before navigating to Reporting; this keeps the combined tour one continuous video with correct section zooms.
