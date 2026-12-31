# Baseline weaknesses

| Cluster | Count | Failed cases | Missing capability |
| --- | --- | --- | --- |
| W1 Portal KPI scorecard missing | 3 | H01, H12, H14 | No portal-style KPI table (period banners `#9C0006`, header rows, rating arrows/codes, summary strip) and no `cr714_kpi1..8` fields in demo/live selects |
| W2 KPI parsing and safety missing | 2 | H04, H05 | No defensive parser for malformed KPI JSON, no escaping/empty-value handling, no KPI fields in the saved review `ratings` map |
| W3 Attendance, extended ratings and rating codes missing | 3 | H02, H03, H06 | `ratingFromValue` does not accept `EE/ME/BE`; no attendance pill/field or 11 extended rating columns; overall code reviews show as unrated |
| W4 EmployeeInformation team dropdowns missing | 4 | H07, H08, H09, H10 | No team owner/department dropdowns in demo or live; only 8-persona `#demo-manager` or fixed signed-in scope |
| W5 CSV portal result columns missing | 1 | H11 | Export header has only the original 10 columns; no Attendance Rating / KPI Results / counts |

Total: 13 failed cases (H13, H15 passed baseline guardrails).
