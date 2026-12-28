# Action Tracker — Power BI project (local/test)

Power BI project (PBIP) for tracking ACT actions from start to finish. It focuses on the Action fields (Action, Action Tag and Effective Action) with per action counts such as Total Assigned, Emails Sent, Notes Saved and Actions Completed, then compares the Dataverse Audit Log with the Fact Table and the upcoming 3 Month Only Fact Table by Rep, SR Manager, Manager, Department and ActivityType. MVGO has a dedicated normalized view on page 14.

## Folder roles (source of truth)

- **`action-tracker-pbi/` (this folder):** local/test PBIP. Uses local JSON test data (`DataFolder` -> `test-data/`). Use this for safe edits, demos, and test refreshes.
- **`action-tracker-live/`:** live-source PBIP. Points to real Dataverse/SQL/Excel sources. Use this for live refresh and production changes.
- **`release/action-tracker/`:** HTML demo app for the Action Tracker.
- **`Action Tracker.pbix` (repo root):** separate root PBIX copy. Do not treat it as the PBIP source of truth.

> The live-source build is in [`../action-tracker-live/`](../action-tracker-live/README.md).

## What is in this folder

| Path | Purpose |
| --- | --- |
| `Action Tracker.pbip` | Power BI project entry point. The semantic model keeps the Dataverse M queries. |
| `Action Tracker.SemanticModel/` | TMDL model: the original 5 Action Tracker tables plus 19 reporting suite tables (sales, customers, reps, items, calendar, logins, calls, logistics, leads, employees, time off, approvals, performance reviews, MVGO, prospecting, data sources and report catalog). |
| `Action Tracker.Report/` | PBIR report with 15 pages at 1280 × 720. |
| `build/build_model.py` | Builds the original Action Tracker tables, measures, relationships and expressions. |
| `build/build_suite_data.py` | Orchestrates the local reporting-suite data build from Employee HUB, Login Logout, Garage/Avaya catalog metadata and the Excel examples. Shared code lives in `suite_common.py`, `suite_extract.py`, `suite_catalog.py` and `suite_aggregate.py`. Live-source extracts stay local and are ignored by git. |
| `build/build_suite_model.py` | Adds the 19 reporting suite tables, measures, relationships, `DataFolder` parameter and friendly `Field Label` column. |
| `build/build_report.mjs` | Builds the 15 PBIR pages. |
| `build/validate_pbip.py` | Checks model refs, relationships, report field refs, raw source-prefix leaks and portable local paths. |
| `build/make_test_data.py` | Generates the original Action Tracker synthetic test data in `test-data/`. |
| `build/make_preview.py` | Copies the project to a temp folder, sets `DataFolder` and swaps the original M queries to read `test-data/` JSON. |
| `screenshots/` | Power BI Desktop screenshots of the original 7 pages with test data refreshed. |
| `PAGE-GUIDE.md` | What each page answers and what to look for. |
| `MEASURES.md` | Measure list, logic and verified test values. |
| `DEMO-REPORT.md` | Guided 7-page demo script and recorded results. |

## Reporting suite extension (2026-12-17)

- Added 8 pages: Sales Performance, Sales by Action & Account, Calls & Avaya, Login / Logout, Logistics & Leads, Workforce, MVGO & Prospecting, and Data Sources & Field Dictionary.
- 12M Sales, Gross Profit and Gross Margin % live on pages 08 and 09. Executive Summary and Rep Performance focus on per action counts, audit coverage and finish coverage.
- Added 12-month sales by action, account, rep and status. The Employee HUB sales tables are live connections with no local cache, so the local sales rows are clearly labelled test data built from the same schema and relationships.
- Added friendly `Field Label` values (Action, Action Tag, Effective Action) and hid the raw logical field name in `ACT_Audit_Changes`. Report JSON and the HTML app contain no raw source prefixes.
- Added 19 local test tables for calls, login/logout, logistics, leads, employees, time off, approvals, performance reviews, MVGO, prospecting and the Garage/Avaya report catalog. The catalog has 108 rows: 22 Garage pages, 32 Garage fields, 1 Garage measure, 8 Avaya pages and 45 Avaya measures. Local login data ends 2026-07-29; “Logged In Today” uses the latest data day in the extract.
- The report has 13 relationships: rep keys join Sales → Sales Reps → ACT_Org_Hierarchy and ACT facts → org; Sales joins Customers, Items and Calendar; Calls and Call Hours join Calendar on `CallDate`; Logins joins Login Monthly on `LoginMonth`. Pages 08/09 use `ACT_Org_Hierarchy[Rep]`; page 11 charts use `Logins` rows so slicers filter them.
- The separate HTML app is at `release/reporting-suite/index.html` and on the Local App Shelf at `http://127.0.0.1:4440/reporting-suite/index.html`. It has 8 pages, shared `render.js` helpers, separate `app.js` / `styles.css` files, and auto-refreshes every 5 minutes.
- The 15-page PBIP was checked with `python build/validate_pbip.py` (26 model tables, 13 relationships, 140 report field refs, 15 pages, 108 catalog rows, 0 raw-prefix leaks, 0 errors). Pages 08–15 were opened in Power BI Desktop 2.161 with the local test data refreshed in memory, all eight rendered, and selected filters on pages 08–11 were tested with live card, chart and table updates.

## Action counts and MVGO focus (2026-12-17)

- ACT report pages 01–07 now lead with the Action fields. `ACT_Facts` and `ACT_Facts_3Month_Only` include hidden helper columns `FactNoteText` and `IsEmailActivityRaw` from the fact source.
- New measures on `ACT_Facts`: `Total Assigned` 158 (same as Total Actions), `Emails Sent` 77, `Notes Saved` 81, `Actions Completed` 80, `Actions In Progress` 42, `Actions Pending` 25, `Email Opened` 21 and `Email Replied` 29. `ACT_Facts_3Month_Only` adds `Upcoming Emails Sent` 23 and `Upcoming Notes Saved` 25.
- Page 01 Executive Summary leads with eight cards: Total Assigned, Emails Sent, Notes Saved, Actions Completed, Actions In Progress, Actions Pending, Audit Coverage % and Upcoming 3 Month Actions, plus a per action scorecard; page 02 audits by Action, Action Tag and Effective Action; page 03 shows action field change events and assigned vs finished counts; pages 04 and 05 add assigned, email, note and completed counts by rep and org level; page 06 adds upcoming action counts.
- Page 14 MVGO & Prospecting now leads with MVGO. The local extract keeps the latest 5,000 manual requests (was 1,500): 134 reps, 4,698 accounts, 4,958 requests with saved notes (99.2%), 3,674 action requests, 4,958 category requests and 2,170 pricing concerns. Rep names are title-cased, requested actions are canonicalized, and `PrimaryCategory` / `PrimaryConcern` pick the first normalized value. New MVGO measures: `MVGO Reps`, `MVGO Accounts`, `MVGO Notes Saved`, `MVGO Notes Saved %`, `MVGO Action Requests`, `MVGO Category Requests`, `MVGO Pricing Concerns`. `MVGO Completed` and `MVGO Completion %` remain, but completion time is populated on all 5,000 rows so completion % is not used as a hero card.
- Prospecting keeps the recent 1,000 rows and the compact snapshot on page 14.
- Page 07 How to Use and page 15 Data Sources & Field Dictionary describe the action counts, Action filters and MVGO fields.
- `release/reporting-suite` (Actions page and Workforce → MVGO Requests tab) and the 7-page `release/action-tracker` local demo now show the same action counts, Action/Action Tag/Effective Action filters and expanded MVGO view.
- This pass was checked with `python build/validate_pbip.py` (26 tables, 13 relationships, 140 report field refs, 15 pages, 108 catalog rows, 0 errors), `validate_live_pbip.py` (0 errors), the Playwright app tests, and a Power BI Desktop refresh of the rebuilt preview PBIP from local test data; pages 01–07 and 14 were visually checked and layout fixes were applied.

## Local test data

- Committed seeds from `build/make_test_data.py` are synthetic: original facts, audits, org rows, sales, customers, items, calendar, call hours, monthly logins, data sources and report catalog contain no personal records.
- `build/build_suite_data.py` also builds ten local extracts from the source PBIX and Excel files: `approvals.json`, `calls.json`, `employees.json`, `leads.json`, `logins.json`, `logistics.json`, `mvgo_requests.json`, `performance_reviews.json`, `prospecting.json` and `time_off.json`. They contain real employee or customer records, are ignored by `test-data/.gitignore`, and must stay local. Run `python build/build_suite_data.py` to generate them. `mvgo_requests.json` holds the latest 5,000 normalized MVGO manual requests.
- The 19 suite tables read JSON through the `DataFolder` Power Query parameter. Set `DataFolder` to the full local `action-tracker-pbi/test-data` path in Power BI Desktop before refresh, or run `python build/make_preview.py`; the preview copy sets `DataFolder` for the temp folder automatically.
- The shared rep key is `Text.Lower(Text.Trim(Rep))`. `Sales[SalesRepKey]` joins `Sales Reps[RepKey]`, and `Sales Reps[RepKey]` joins `ACT_Org_Hierarchy[RepKey]`. `Calls` and `Call Hours` carry `CallDate` for the Calendar relationship; `Call Hours` is aggregated at month × hour grain.

## Verified in Power BI Desktop (15-page build)

- 2026-12-17 action-count/MVGO pass: refreshed the rebuilt preview PBIP in Power BI Desktop from local test data and visually checked pages 01–07 and 14. Fixed clipped page 01 cards, chart scrollbars, matrix/table column overflow and text-box clipping; MVGO cards now show exact counts (5,000 / 3,674 / 4,958 / 4,958 / 2,170 / 134). The preview instance was closed without saving.
- Opened `Action Tracker.pbip` in Power BI Desktop 2.161 with all 24 import tables refreshed from the local test JSON through `DataFolder` and the Modeling MCP. Changes stayed in memory only; the test instance was closed without saving and the workspace PBIP kept `DataFolder = "test-data"`.
- Pages 08–15 rendered with populated cards, charts and tables. Selected filter checks on pages 08–11: Rep on page 08, Account on page 09, Direction and Result on page 10, Shift and Latest day only on page 11. Exact measured values are in `MEASURES.md`; page-level checks are in `PAGE-GUIDE.md`.
- Fixes verified in this pass: Calls measures use `KEEPFILTERS` on their own Direction/Result columns and `+ 0`; Answer Rate returns 0 when no calls match. Logins Short Shifts, Extended Shifts and Still Logged In return 0 when empty. The page 08 note fits its slicer row and the page 11 Latest Login Date card shows the full `07/29/2026` date.
- Earlier pass on the original 7 pages: Total Actions **158**, Audit Coverage **72.8%**, Audited Actions **115**, Audit Log Rows **263**, Audit Rows Missing in Fact **7**, Audit Match Rate **97.3%**, Finish Coverage **93.0%**, Actions with Finish Value **147**, Avg Start to Finish **3.1 days**, Upcoming 3 Month Actions **48**, Upcoming with Audit **28**, Upcoming without Audit **20**, Upcoming Audit Coverage **58.3%**.
- `powerbi-report-author validate "Action Tracker.pbip"` returns `succeededWithWarnings` with 0 diagnostics (the only warning is that the remote PBIR schema URL could not be reached).
- The production M queries still point at Dataverse, so a live refresh needs a Dataverse sign-in. No live Dataverse data was pulled for the test run.

## Open and refresh

1. Open `Action Tracker.pbip` in Power BI Desktop.
2. Sign in to the ACT Dataverse environment (`https://org23279050.crm.dynamics.com`).
3. Select **Refresh**. The model loads the fact table, audit log and employee hierarchy, then builds `ACT_Audit_Changes` and `ACT_Facts_3Month_Only`.
4. For a test run without Dataverse sign-in, run `python build/build_suite_data.py` if you need the local reporting-suite extracts, then run `python build/make_preview.py` and open `Action Tracker.pbip` from the printed temp folder. Refresh the model to load the local JSON files. For a direct PBIP refresh, set the `DataFolder` parameter to the full local `action-tracker-pbi/test-data` path.

The original `Action Tracker.pbix` was never changed. The Desktop Bridge exposes no Save As call, so this package ships the PBIP source. To create a PBIX, open the PBIP in Desktop and use **File > Save as**.

## Live-source variant

This folder is the local test PBIP and reads local JSON from `test-data/`. For the real live-source model, open `../action-tracker-live/Action Tracker.pbip`. It keeps the same 15 pages and 26 tables, points the suite tables at Dataverse, the HUB SQL endpoint, Inside Sales and the Excel folders, and adds incremental refresh policies (Sales: 12 months kept; Calls, Call Hours, Logins, ACT_Facts, ACT_Audits_Prepared, ACT_Audit_Changes: 24 months kept; 1 month refreshed per table). See `../action-tracker-live/README.md` for sources, parameters, gateway/capacity needs and validation.

## Rebuild

```bash
python build/build_model.py
python build/build_suite_data.py
python build/build_suite_model.py
node build/build_report.mjs
python build/make_preview.py
python build/validate_pbip.py
```

`build_model.py` uses the original Dataverse expressions via `fnGetDataversePages`. The org query detects the employee column names at refresh time and fills missing mapping columns with nulls.
