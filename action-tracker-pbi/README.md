# Action Tracker — Power BI project

Power BI project (PBIP) for tracking ACT actions from start to finish. It compares the Dataverse Audit Log with the Fact Table and the upcoming 3 Month Only Fact Table, by Rep, SR Manager, Manager, Department and ActivityType.

## What is in this folder

| Path | Purpose |
| --- | --- |
| `Action Tracker.pbip` | Power BI project entry point. The semantic model keeps the Dataverse M queries. |
| `Action Tracker.SemanticModel/` | TMDL model: the original 5 Action Tracker tables plus 19 reporting suite tables (sales, customers, reps, items, calendar, logins, calls, logistics, leads, employees, time off, approvals, performance reviews, MVGO, prospecting, data sources and report catalog). |
| `Action Tracker.Report/` | PBIR report with 15 pages at 1280 × 720. |
| `build/build_model.py` | Builds the original Action Tracker tables, measures, relationships and expressions. |
| `build/build_suite_data.py` | Builds local test data from Employee HUB, Login Logout and the Excel examples for the reporting suite. Live-source extracts stay local and are ignored by git. |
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
- Rep Performance now includes 12M Sales and Gross Margin %. Executive Summary includes 12M Sales in the rep snapshot.
- Added 12-month sales by action, account, rep and status. The Employee HUB sales tables are live connections with no local cache, so the local sales rows are clearly labelled test data built from the same schema and relationships.
- Added friendly `Field Label` values (Action, Action Tag, Effective Action) and hid the raw logical field name in `ACT_Audit_Changes`. Report JSON and the HTML app contain no raw source prefixes.
- Added 19 local test tables for calls, login/logout, logistics, leads, employees, time off, approvals, performance reviews, MVGO, prospecting and the Garage/Avaya report catalog (22 Garage pages, 8 Avaya pages and 45 Avaya measures). Local login data ends 2026-07-29; “Logged In Today” uses the latest data day in the extract.
- The separate HTML app is at `release/reporting-suite/index.html` and on the Local App Shelf at `http://127.0.0.1:4440/reporting-suite/index.html`. It has 8 pages and auto-refreshes every 5 minutes.
- The 15-page PBIP was checked with `python build/validate_pbip.py` (26 model tables, model refs, 5 sales relationships, 136 report field refs, 15 pages, 0 raw-prefix leaks). The new pages were not opened in Power BI Desktop in this pass.

## Local test data

- Committed seeds from `build/make_test_data.py` are synthetic: original facts, audits, org rows, sales, customers, items, calendar, call hours, monthly logins, data sources and report catalog contain no personal records.
- `build/build_suite_data.py` also builds ten local extracts from the source PBIX and Excel files: `approvals.json`, `calls.json`, `employees.json`, `leads.json`, `logins.json`, `logistics.json`, `mvgo_requests.json`, `performance_reviews.json`, `prospecting.json` and `time_off.json`. They contain real employee or customer records, are ignored by `test-data/.gitignore`, and must stay local. Run `python build/build_suite_data.py` to generate them.
- The 19 suite tables read JSON through the `DataFolder` Power Query parameter. Set `DataFolder` to the full local `action-tracker-pbi/test-data` path in Power BI Desktop before refresh, or run `python build/make_preview.py`; the preview copy sets `DataFolder` for the temp folder automatically.

## Verified in Power BI Desktop (original 7-page build)

- Opened `Action Tracker.pbip` in Power BI Desktop 2.161 through a preview clone that reads the local test JSON.
- Refreshed all 5 original model tables with the Modeling MCP. All 7 original pages rendered and were captured with `powerbi-desktop screenshot-all`.
- Verified values: Total Actions **158**, Audit Coverage **72.8%**, Audited Actions **115**, Audit Log Rows **263**, Audit Rows Missing in Fact **7**, Audit Match Rate **97.3%**, Finish Coverage **93.0%**, Actions with Finish Value **147**, Avg Start to Finish **3.1 days**, Upcoming 3 Month Actions **48**, Upcoming with Audit **28**, Upcoming without Audit **20**, Upcoming Audit Coverage **58.3%**.
- `powerbi-report-author validate "Action Tracker.pbip"` returns `succeededWithWarnings` with 0 diagnostics (the only warning is that the remote PBIR schema URL could not be reached).
- The production M queries still point at Dataverse, so a live refresh needs a Dataverse sign-in. No live Dataverse data was pulled for the test run.

## Open and refresh

1. Open `Action Tracker.pbip` in Power BI Desktop.
2. Sign in to the ACT Dataverse environment (`https://org23279050.crm.dynamics.com`).
3. Select **Refresh**. The model loads the fact table, audit log and employee hierarchy, then builds `ACT_Audit_Changes` and `ACT_Facts_3Month_Only`.
4. For a test run without Dataverse sign-in, run `python build/build_suite_data.py` if you need the local reporting-suite extracts, then run `python build/make_preview.py` and open `Action Tracker.pbip` from the printed temp folder. Refresh the model to load the local JSON files. For a direct PBIP refresh, set the `DataFolder` parameter to the full local `action-tracker-pbi/test-data` path.

The original `Action Tracker.pbix` was never changed. The Desktop Bridge exposes no Save As call, so this package ships the PBIP source. To create a PBIX, open the PBIP in Desktop and use **File > Save as**.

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
