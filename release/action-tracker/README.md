# Action Tracker — local Power BI dashboard and package

This folder holds the local Power BI-style demo and the packaged project.

## Try the local dashboard

Open `http://127.0.0.1:4440/action-tracker/index.html` on the Local App Shelf (port 4440). The Action Tracker app has 7 pages, a **Start demo tour** button, filters and slicers, charts, tables and the same synthetic test data as the Power BI preview. The report leads with per action counts: Total Assigned 158, Emails Sent 77, Notes Saved 81, Actions Completed 80, In Progress 42 and Pending 25, plus Action, Action Tag and Effective Action filters and a per action scorecard. The separate Reporting Suite app at `http://127.0.0.1:4440/reporting-suite/index.html` has 8 pages for sales, calls, logins, logistics, leads, workforce and sources; its Actions page uses the same action counts and its Workforce → MVGO Requests tab is the expanded MVGO view (latest 5,000 requests, 134 reps, 4,958 notes saved, 3,674 action requests). Everything is computed from `test-data.json`; no sign-in and no network call are needed.

The Playwright demo (`tests/action-tracker-demo.spec.js`) passes all 7 pages and 23 tour KPI checks, plus Action, Action Tag and Effective Action filter assertions, and writes screenshots and `demo-result.json` to `test-results/action-tracker/demo/`. After the action-count update, the Action Tracker demo test and `tests/reporting-suite.spec.js` (Actions cards and MVGO totals) both pass.

## Package

`Action-Tracker-PowerBI-Project.zip` contains:

- `Action Tracker/` — the PBIP project (`Action Tracker.pbip`, PBIR report, TMDL semantic model, build scripts, synthetic `test-data/`, real Desktop screenshots). The current `action-tracker-pbi/` project has 15 pages (the original 7 plus 8 reporting suite pages) and 13 relationships; see `../../action-tracker-pbi/PAGE-GUIDE.md`. The live-source variant is in `action-tracker-live/`.
- `docs/` — project README, page guide, measures and demo report.
- `local-demo/` — copy of this local Power BI-style app with `test-data.json` and the Playwright demo screenshots/result.

## Notes

- `Action-Tracker-PowerBI-Project.zip` is a local build artifact and is ignored by git. Rebuild the package from the project files when needed.
- The original `Action Tracker.pbix` was not changed.
- The PBIP semantic model keeps the Dataverse M sources. A live refresh needs a Dataverse sign-in. The packaged test run uses synthetic local JSON data.
- Power BI Desktop 2.161 opened the preview PBIP, refreshed all 5 original tables and rendered the original 7 pages. `powerbi-report-author validate` reports 0 diagnostics on that 7-page build. The 15-page extension was validated structurally with `action-tracker-pbi/build/validate_pbip.py` (26 tables, 13 relationships, 140 report field refs, 15 pages, 108 catalog rows, 0 errors); the 2026-12-17 action-count and MVGO update was checked with that validator, `action-tracker-live/build/validate_live_pbip.py` (0 errors), the Playwright tests, and a Power BI Desktop refresh of the rebuilt preview PBIP from local test data; pages 01–07 and 14 were visually checked and layout fixes were applied.
- The Desktop Bridge has no Save As call; to make a `.pbix`, open `Action Tracker.pbip` in Power BI Desktop and use **File > Save as**.
