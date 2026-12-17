# Action Tracker — page guide

The report has 15 pages at 1280 × 720. The original 7 pages use the Action Tracker model; the 8 reporting suite pages add sales, calls, login/logout, logistics, leads, workforce and source pages. The same model drives every page.

| # | Page | Question it answers | What to check |
| --- | --- | --- | --- |
| 01 | **Executive Summary** | Are ACT actions tracked from start to finish? | Total Actions 158, Audit Coverage 72.8%, Finish Coverage 93.0%, Avg Start to Finish 3.1 days, Upcoming 3 Month Actions 48. Department, SR Manager, Manager and Rep slicers filter the page. |
| 02 | **Audit vs Fact** | Does the Dataverse Audit Log reconcile to the Fact Table? | Audit Log Rows 263, Audited Actions 115, Audit Rows Missing in Fact 7, Audit Match Rate 97.3%, Actions without Audit 43. Audit coverage and gaps by rep. |
| 03 | **Action Lifecycle** | Which action fields change, and how long does an action take? | 387 action change events across 122 actions, 147 actions with a finish value, 3.1 days average from first to last audit row. |
| 04 | **Rep Performance** | Which reps carry volume and quality gaps? | 8 active reps, 19.8 actions per rep, volume, audit and finish coverage, cycle time and upcoming workload. |
| 05 | **Org Rollup** | Which managers, SR managers and departments trail? | Manager/SR Manager/Department rollups plus a Department × ActivityType matrix. |
| 06 | **Upcoming 3 Months** | What is due in the next 3 months, and does it have audit evidence? | Upcoming 3 Month Only Fact Table = current UTC month plus the next two months. 48 actions, 28 with audit, 20 without, 58.3% coverage, 30.4% of all fact actions. |
| 07 | **How to Use** | How do I read the numbers and refresh the data? | Page guide, metric definitions, data sources, refresh checklist and packaging notes. |
| 08 | **Sales Performance** | How are sales trending over 12 months? | 12M Sales, 12M Gross Profit, Gross Margin %, Active Accounts, Avg Order Value and Sales per Rep. Slicers: Rep, Account class, Action, Status. Trend, rep, action, status and item group charts. |
| 09 | **Sales by Action & Account** | What did each action, account, rep and status sell? | Matrix by Action and Status, rep vs action chart, and account/rep/action/status detail table with sales, GP, margin and orders. |
| 10 | **Calls & Avaya** | Where do calls come from and how are they resolved? | Total, inbound, outbound, established, answer rate and call minutes. Monthly, hourly, result and rep views. Avaya catalog note. |
| 11 | **Login / Logout** | Who is logged in on the latest data day? | Logged In Today (latest data day), Latest Login Date, Avg Hours, Short Shifts, Still Logged In, Login Rows. Latest-day slicer and agent detail table. |
| 12 | **Logistics & Leads** | How do logistics issues and leads progress? | Logistics logs, completion rate, avg hours; leads, conversion %, quoted leads. Status, issue type, rep and recent detail. |
| 13 | **Workforce** | What is the people and request picture? | Active Employees, Time Off Requests, PTO Hours, Approvals, Performance Reviews. Department, leave type, approval, time-off and review views. |
| 14 | **MVGO & Prospecting** | What are reps requesting and prospecting? | MVGO requests, completed %, by action and concern; prospecting accounts, reps, actions and recent rows. |
| 15 | **Data Sources & Field Dictionary** | What was ingested and what are the front-end field names? | 17 source catalog rows, 76 Garage/Avaya catalog items (pages and measures) and the normalized field dictionary. Raw logical field names are hidden. |

## Notes

- **Start** of an action = first audit row by `createdon`. **Finish** = last audit row. **Finish value** = nonblank `FactEffectiveAction` on the fact row.
- **Audit Coverage %** = fact actions with at least one matching audit row ÷ all fact actions.
- **Audit Match Rate %** = audit rows whose `FactRecordID` exists in the fact table ÷ all audit rows.
- **Upcoming window** is derived from `Date.From(DateTimeZone.UtcNow())`: first day of the current UTC month through the end of the second following month.
- **Field names** are normalized in the report. `ACT_Audit_Changes.Field Label` shows Action, Action Tag and Effective Action; the raw `Field` column is hidden.
- Sales rows are local test data for 12 full months (2025-12-01 to 2026-11-30) built from the Employee HUB sales schema and relationships because the HUB sales tables are live connections with no local cache. `Sales Reps` now relates to `ACT_Org_Hierarchy`, so rep slicers filter sales on existing pages.
- Login hours use the time-typed `Hours Worked` column. The 2026 average is 8.99 hours per login row; the latest data day averages 9.22 hours.
- Local login data ends 2026-07-29. “Logged In Today” uses the latest data day in the extract; a live refresh uses today.
- The original 7 pages keep Dataverse M sources; the new reporting suite tables read local JSON from `test-data/`. Refresh needs a sign-in for the Dataverse tables.
