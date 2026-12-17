# Action Tracker — local Power BI dashboard and package

This folder holds the local Power BI-style demo and the packaged project.

## Try the local dashboard

Open `http://127.0.0.1:4440/action-tracker/index.html` on the Local App Shelf (port 4440). The app has 7 pages, a **Start demo tour** button, slicers, charts, tables and the same synthetic test data as the Power BI preview. Everything is computed from `test-data.json`; no sign-in and no network call are needed.

The Playwright demo (`tests/action-tracker-demo.spec.js`) passes all 7 pages and 23 KPI checks and writes screenshots and `demo-result.json` to `test-results/action-tracker/demo/`.

## Package

`Action-Tracker-PowerBI-Project.zip` contains:

- `Action Tracker/` — the PBIP project (`Action Tracker.pbip`, PBIR report, TMDL semantic model, build scripts, synthetic `test-data/`, real Desktop screenshots).
- `docs/` — project README, page guide, measures and demo report.
- `local-demo/` — copy of this local Power BI-style app with `test-data.json` and the Playwright demo screenshots/result.

## Notes

- `Action-Tracker-PowerBI-Project.zip` is a local build artifact and is ignored by git. Rebuild the package from the project files when needed.
- The original `Action Tracker.pbix` was not changed.
- The PBIP semantic model keeps the Dataverse M sources. A live refresh needs a Dataverse sign-in. The packaged test run uses synthetic local JSON data.
- Power BI Desktop 2.161 opened the preview PBIP, refreshed all 5 tables and rendered all 7 pages. `powerbi-report-author validate` reports 0 diagnostics.
- The Desktop Bridge has no Save As call; to make a `.pbix`, open `Action Tracker.pbip` in Power BI Desktop and use **File > Save as**.
