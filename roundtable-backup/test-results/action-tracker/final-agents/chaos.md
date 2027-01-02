# Chaos pass — Action Tracker

## Result

5 of 6 checks passed. 1 Low finding open.

## Checks

6 checks run: empty filter and search, rapid double Next, Escape during tour, slow data load, failed data load, reset after filters.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| C-01 | Low | open | When test-data.json fails to load, the page shows "Could not load data: Failed to fetch. Sign in to Dataverse or check dv-live.js / test-data.json." It names internal files and gives no Retry button; the user must reload the page. |

## What I tried

Throttled test-data.json by 1.5 s: the page kept the "Loading data…" state visible until data arrived. Aborted test-data.json: the error message appeared in place of the report. Double-clicked Next during the tour (advanced two pages as two clicks), pressed Escape, reset conflicting Action and Effective Action filters, and ran empty searches on Audit vs Fact and Rep Performance. No page or console errors during normal flows. Evidence: _screenshots/horde-2027-01-02/action-probe.json.
