# Action Tracker — Playwright demo report

A guided demo tour runs on the local Power BI-style dashboard at `http://127.0.0.1:4440/action-tracker/index.html` (served by the Local App Shelf on port 4440). It uses the same synthetic test data as the Power BI preview.

- Spec: `tests/action-tracker-demo.spec.js`
- Run: `node_modules/.bin/playwright test tests/action-tracker-demo.spec.js --reporter=line`
- Result: **1 test passed, 7 pages visited, 23 KPI assertions passed, 0 console/page errors**
- Artifacts: `test-results/action-tracker/demo/` (`demo-result.json` and 7 screenshots at 1600 × 1000)

## Tour script and page explanations

| Page | What the presenter says | Verified on screen |
| --- | --- | --- |
| 01 Executive Summary | Headline health of ACT actions: 158 tracked actions, 72.8% audit coverage, 93.0% finish coverage, 3.1 days average start-to-finish, and 48 upcoming actions with 58.3% audit coverage. Filter by department, SR manager, manager, rep or activity type. | 158 · 72.8% · 93.0% · 3.1 d · 48 · 58.3% |
| 02 Audit vs Fact | Reconciles 263 Dataverse Audit Log rows to the Fact Table: 115 actions have at least one audit row, 7 audit rows have no matching fact record, the match rate is 97.3%, and 43 fact actions have no audit row. | 263 · 115 · 7 · 97.3% |
| 03 Action Lifecycle | Follows each action from first audit event to finish. 387 field-change events across 122 actions with action changes, 147 actions with a finish value, 3.1 days average from first to last audit row. | 387 · 147 |
| 04 Rep Performance | Compares all 8 active reps on volume, audit coverage, finish coverage, cycle time and upcoming workload. Average is 19.8 actions per rep; sort or search the scorecard. | 8 · 19.8 |
| 05 Org Rollup | Rolls the same measures up by Department, Manager and SR Manager to find a team whose tracking trails, then open Rep Performance for the people behind the gap. | Page visible and tour copy shown |
| 06 Upcoming 3 Months | Forward view from the upcoming 3 Month Only Fact Table (Dec 2026 – Feb 2027): 48 actions, 28 with an audit row, 20 without, 58.3% audit coverage, 30.4% of all fact actions. | 48 · 28 · 20 · 58.3% |
| 07 How to Use | Handover guide: page guide, metric definitions, model tables and refresh steps. | Page visible and tour copy shown |

## Power BI Desktop screenshots

The real Power BI Desktop pages were captured with `powerbi-desktop screenshot-all` after refreshing the model. See `screenshots/` in this folder (`Executive Summary.png` through `How to Use.png`). The Desktop window includes the Filters pane on the right; the report canvas is fully visible on the left.
