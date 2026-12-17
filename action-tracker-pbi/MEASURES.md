# Action Tracker — measures and verified test values

The original Action Tracker values below were produced in Power BI Desktop after refreshing the 5 original model tables from `test-data/` (today = 2026-12-16, upcoming window Dec 2026 – Feb 2027). The reporting suite adds 19 tables, new measures, 13 total relationships and a 108-row report catalog; on 2026-12-17 the 15-page PBIP was opened in Power BI Desktop with all 24 import tables refreshed from local test data. Pages 08–15 rendered and selected filters on pages 08–11 were tested, in addition to `build/validate_pbip.py` and the HTML test data checks. The action-count measures and expanded MVGO view added later on 2026-12-17 were verified in Power BI Desktop after refreshing the rebuilt preview PBIP from local test data; pages 01–07 and 14 were visually checked and layout fixes were applied, in addition to `build/validate_pbip.py` (140 report field refs), `validate_live_pbip.py` and the Playwright tests.

## ACT_Facts

| Measure | Logic | Test value |
| --- | --- | --- |
| Total Actions | `COUNTROWS(ACT_Facts)` | 158 |
| Total Assigned | `COUNTROWS(ACT_Facts)` (same as Total Actions) | 158 |
| Emails Sent | Fact rows with an email activity, email status, `IsEmailActivityRaw = Yes` or `True` | 77 |
| Notes Saved | Non-email, non-MVGO fact rows with nonblank `FactNoteText` or a note activity | 81 |
| Actions Completed | Fact rows with `FactEffectiveAction = Completed` | 80 |
| Actions In Progress | Fact rows with `FactEffectiveAction = In Progress` | 42 |
| Actions Pending | Fact rows with `FactEffectiveAction = Pending` | 25 |
| Email Opened | Fact rows with `EmailStatus = Opened` | 21 |
| Email Replied | Fact rows with `EmailStatus = Replied` | 29 |
| Actions with Audit | Fact rows where `CALCULATE(COUNTROWS(ACT_Audits_Prepared)) > 0` | 115 |
| Actions without Audit | `[Total Actions] - [Actions with Audit]` | 43 |
| Audit Coverage % | `DIVIDE([Actions with Audit], [Total Actions])` | 72.8% |
| Actions with Finish Value | Fact rows with nonblank `FactEffectiveAction` | 147 |
| Finish Coverage % | `DIVIDE([Actions with Finish Value], [Total Actions])` | 93.0% |
| Avg Start to Finish Days | `AVERAGEX` fact rows with audit: `DATEDIFF(MIN(createdon), MAX(createdon), DAY)` | 3.1 |
| Active Reps | `DISTINCTCOUNT(ACT_Facts[AccountRep])` | 8 |
| Avg Actions per Rep | `DIVIDE([Total Actions], [Active Reps])` | 19.8 |

## ACT_Audits_Prepared

| Measure | Logic | Test value |
| --- | --- | --- |
| Audit Log Rows | `COUNTROWS(ACT_Audits_Prepared)` | 263 |
| Audited Actions | `[Actions with Audit]` (fact actions with at least one audit row) | 115 |
| Audit Rows Matched to Fact | Audit rows whose `FactRecordID` exists in `ACT_Facts` | 256 |
| Audit Rows Missing in Fact | `[Audit Log Rows] - [Audit Rows Matched to Fact]` | 7 |
| Audit Match Rate % | `DIVIDE([Audit Rows Matched to Fact], [Audit Log Rows])` | 97.3% |
| Distinct Audit Users | `DISTINCTCOUNT(ACT_Audits_Prepared[AuditUser])` | — |

## ACT_Audit_Changes

Audit rows are parsed into one row per changed field and shown in the report with friendly `Field Label` values: Action, Action Tag and Effective Action. The raw logical field name is hidden. The table relates to `ACT_Facts` on `FactRecordID`.

| Measure | Test value |
| --- | --- |
| Action Change Events | 387 |
| Actions with Action Changes | 122 |
| Trigger Changes | 178 |
| Action Tag Changes | 106 |
| Effective Action Changes | 103 |
| Latest Change Date | — |

## ACT_Facts_3Month_Only

Rows from `ACT_Facts_Raw` with `FactActivityDate` from the first day of the current UTC month to the day before the month three months ahead. Adds `HorizonMonth` (`yyyy-MM`).

| Measure | Logic | Test value |
| --- | --- | --- |
| Upcoming 3 Month Actions | `COUNTROWS(ACT_Facts_3Month_Only)` | 48 |
| Upcoming 3 Month with Audit | `SUMX` upcoming facts: count matching audit rows by `FactRecordID`; return 1 when > 0 | 28 |
| Upcoming 3 Month without Audit | `[Upcoming 3 Month Actions] - [Upcoming 3 Month with Audit]` | 20 |
| Upcoming Audit Coverage % | `DIVIDE([Upcoming 3 Month with Audit], [Upcoming 3 Month Actions])` | 58.3% |
| Upcoming Share of Actions % | `DIVIDE([Upcoming 3 Month Actions], [Total Actions])` | 30.4% |
| Upcoming Reps | `DISTINCTCOUNT(ACT_Facts_3Month_Only[AccountRep])` | 8 |
| Upcoming Emails Sent | Upcoming 3-month rows using the same email rule as Emails Sent | 23 |
| Upcoming Notes Saved | Upcoming 3-month rows using the same note rule as Notes Saved | 25 |

## ACT_Org_Hierarchy

`ACT_Org_Hierarchy_Raw` pulls `cr714_employeeinformation1s` through `fnGetDataversePages` and detects the name/manager/SR manager/department columns from the response. Missing fact reps are added as **Unassigned**. Measures: `Org Reps` (distinct `RepKey`), `Reps with Upcoming Actions`.

## Reporting suite measures and test values

The reporting-suite values below were verified in Power BI Desktop on 2026-12-17 after refreshing all 24 import tables from local test data, and checked against `build/validate_pbip.py` and `release/reporting-suite/test-data.json`.

| Area | Measure or check | Test value |
| --- | --- | --- |
| Sales | 12M Sales / 12M Gross Profit / Gross Margin % | $1,951,008 / $586,197 / 30.0% card (30.05% exact) |
| Sales | Sales Orders / Active Accounts / Avg Order Value | 2,040 / 39 / $956 |
| Calls | Total Calls (2026-01 to 2026-08) / Inbound / Outbound | 803,453 / 341,733 / 461,687 |
| Calls | Established / Missed / Answer Rate % | 687,855 / 63,093 / 85.6% |
| Calls | Call Minutes / Avg Call Minutes / Reps | 1,450,478 / 1.81 / 206 |
| Calls | `Call Hours` month × hour rows / call reconciliation | 125 / 803,453 |
| Calls | Direction=Inbound | Total 341,733; Inbound 341,733; Outbound 0; Established 278,640; Missed 63,093; Answer Rate 81.5% |
| Calls | Direction=Inbound + Result=Missed | Total 63,093; Inbound 63,093; Outbound 0; Established 0; Answer Rate 0.0%; Call Minutes 0.0 |
| Logins | 2026 Avg Hours / latest-day Avg Hours | 8.99 / 9.22 |
| Logins | Latest Login Date / Logged In Today (latest data day) | 2026-07-29 / 124 |
| Logins | 2026 Login Rows / Agents / Short Shifts / Extended Shifts / Still Logged In | 18,021 / 202 / 3,020 / 6,708 / 0 |
| Logins | Shift=Extended | Logged In 49; Avg Hours 9.8; Short Shifts 0; Login Rows 7K; Still Logged In 0 |
| Logins | Latest day only=True | Avg Hours 9.2; Short Shifts 17; Login Rows 124; Extended 49; Regular 58 |
| Actions | Avg Start to Finish Days / Total Actions | 3.1 / 158 |
| Action counts | Total Assigned / Emails Sent / Notes Saved / Completed | 158 / 77 / 81 / 80 |
| Action counts | In Progress / Pending / Email Opened / Email Replied | 42 / 25 / 21 / 29 |
| Upcoming counts | Upcoming 3 Month Actions / Emails Sent / Notes Saved | 48 / 23 / 25 |
| MVGO | Requests (latest 5,000) / Reps / Accounts | 5,000 / 134 / 4,698 |
| MVGO | Notes Saved / Notes Saved % / Action Requests | 4,958 / 99.2% / 3,674 |
| MVGO | Category Requests / Pricing Concerns / Completed | 4,958 / 2,170 / 5,000 |
| Prospecting | Accounts / Reps | 1,000 / 120 |
| Catalog | Garage + Avaya rows (pages, fields, measures) | 108 |

## MVGO measure definitions

- `MVGO Requests` = `COUNTROWS('MVGO Requests')` (latest 5,000 manual requests in the local extract).
- `MVGO Reps` = distinct `EmployeeName`; `MVGO Accounts` = distinct `Company`.
- `MVGO Notes Saved` = rows with nonblank `Notes`; `MVGO Notes Saved %` = Notes Saved ÷ MVGO Requests.
- `MVGO Action Requests` = rows where `RequestedAction` is not blank or Unspecified.
- `MVGO Category Requests` = rows with a nonblank `CategoryOpportunity`.
- `MVGO Pricing Concerns` = rows where `Concern` contains Pricing.
- `MVGO Completed` / `MVGO Completion %` remain for compatibility. `CompletionTime` is populated on all 5,000 rows, so completion % is 100% and is not a hero card.

## Relationships

- `ACT_Facts[RepKey]` → `ACT_Org_Hierarchy[RepKey]`
- `ACT_Facts_3Month_Only[RepKey]` → `ACT_Org_Hierarchy[RepKey]`
- `ACT_Audits_Prepared[FactRecordID]` → `ACT_Facts[FactRecordID]`
- `ACT_Audit_Changes[FactRecordID]` → `ACT_Facts[FactRecordID]`
- `Sales[OrderAccount]` → `Customers[Account Number]`
- `Sales[SalesRepKey]` → `Sales Reps[RepKey]`
- `Sales Reps[RepKey]` → `ACT_Org_Hierarchy[RepKey]`
- `Sales[ItemID]` → `Items[Item ID]`
- `Sales[InvoiceDate]` → `Calendar[Date]`
- `Calls[CallDate]` → `Calendar[Date]`
- `Call Hours[CallDate]` → `Calendar[Date]`
- `Logins[LoginMonth]` → `Login Monthly[MonthKey]`

## Fixes verified this pass

- 2026-12-17 action-count/MVGO pass: the rebuilt preview PBIP was refreshed in Power BI Desktop from local test data and pages 01–07 and 14 were visually checked. Fixed clipped page 01 cards, chart scrollbars, matrix/table column overflow and text-box clipping; MVGO cards now show exact counts (5,000 / 3,674 / 4,958 / 4,958 / 2,170 / 134). Playwright specs assert the action-count cards, Action/Action Tag/Effective Action filters and MVGO totals.
- Calls measures `Inbound Calls`, `Outbound Calls`, `Established Calls` and `Missed Calls` use `KEEPFILTERS` on their own Direction/Result columns plus `+ 0`, and `Answer Rate %` uses `DIVIDE(..., ..., 0)`. Before this fix, Direction=Inbound still showed 462K outbound calls, and Direction=Inbound + Result=Missed showed 279K established calls, 441.6% answer rate and `--` outbound. The rebuilt model and Desktop visuals now show 0 outbound, 0 established and 0.0% answer rate.
- `Short Shifts`, `Extended Shifts` and `Still Logged In` add `+ 0`, so filtered results with no matching rows show 0 instead of blank/`--`. The Latest Login Date card uses a smaller font so `07/29/2026` is not truncated, and the page 08 note fits its slicer row.
- Login hours use the time-typed `Hours Worked` column (Excel day fractions × 24), not the wrong time field: 2026 average 8.99 hours and latest-day average 9.22 hours.
- Sales rows carry `SalesRepKey`; `Sales Reps` carries `RepKey`; rep pages 08/09 use `ACT_Org_Hierarchy[Rep]`, so rep filters match sales and actions.
- `Calls` and `Call Hours` have `CallDate`; `Call Hours` is aggregated by month × hour with `CallMonth`/`CallDate`, and both relate to `Calendar`.
- `Logins[LoginMonth]` relates to `Login Monthly[MonthKey]`; `Login Monthly[MonthName]` sorts by `MonthKey`. Page 11 charts use `Logins` rows and average hours so slicers filter them.
- Garage/Avaya catalog extraction now includes 22 Garage pages, 32 unique Garage fields, 1 Garage measure, 8 Avaya pages and 45 Avaya measures (108 rows), replacing the old 76-row pages-only count.
- The data pipeline is split into `suite_common.py`, `suite_extract.py`, `suite_catalog.py`, `suite_aggregate.py` and `build_suite_data.py`; aggregation is single-pass instead of quadratic.
- The HTML app is split into `styles.css`, `render.js` and `app.js`; Calls direction/result charts and Sales item/action/status charts follow the selected filters, and unfiltered hourly call labels say so explicitly.

- TMDL annotation indentation for the two new M expressions (`ACT_Facts_3Month_Raw`, `ACT_Org_Hierarchy_Raw`) — a root-level `PBI_ResultType` annotation blocked Desktop from opening the PBIP.
- Multi-line DAX measures are fenced with triple backticks.
- `Audited Actions` now counts fact actions with an audit row (115), not distinct audit `FactRecordID` values (122, which includes 7 orphan audit rows).
- `Upcoming 3 Month with Audit` uses the row's `FactRecordID` variable. Earlier `VALUES()` inside `SUMX` forced all 48 upcoming rows to count as audited.
