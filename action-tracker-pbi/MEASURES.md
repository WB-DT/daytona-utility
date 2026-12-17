# Action Tracker — measures and verified test values

The original Action Tracker values below were produced in Power BI Desktop after refreshing the 5 original model tables from `test-data/` (today = 2026-12-16, upcoming window Dec 2026 – Feb 2027). The reporting suite adds 19 tables and new measures; those were checked structurally with `build/validate_pbip.py` and against the HTML test data, not in Power BI Desktop.

## ACT_Facts

| Measure | Logic | Test value |
| --- | --- | --- |
| Total Actions | `COUNTROWS(ACT_Facts)` | 158 |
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

## ACT_Org_Hierarchy

`ACT_Org_Hierarchy_Raw` pulls `cr714_employeeinformation1s` through `fnGetDataversePages` and detects the name/manager/SR manager/department columns from the response. Missing fact reps are added as **Unassigned**. Measures: `Org Reps` (distinct `RepKey`), `Reps with Upcoming Actions`.

## Relationships

- `ACT_Facts[RepKey]` → `ACT_Org_Hierarchy[RepKey]`
- `ACT_Facts_3Month_Only[RepKey]` → `ACT_Org_Hierarchy[RepKey]`
- `ACT_Audits_Prepared[FactRecordID]` → `ACT_Facts[FactRecordID]`
- `ACT_Audit_Changes[FactRecordID]` → `ACT_Facts[FactRecordID]`

## Fixes verified this pass

- TMDL annotation indentation for the two new M expressions (`ACT_Facts_3Month_Raw`, `ACT_Org_Hierarchy_Raw`) — a root-level `PBI_ResultType` annotation blocked Desktop from opening the PBIP.
- Multi-line DAX measures are fenced with triple backticks.
- `Audited Actions` now counts fact actions with an audit row (115), not distinct audit `FactRecordID` values (122, which includes 7 orphan audit rows).
- `Upcoming 3 Month with Audit` uses the row's `FactRecordID` variable. Earlier `VALUES()` inside `SUMX` forced all 48 upcoming rows to count as audited.
