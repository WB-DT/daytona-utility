# Power pass — Action Tracker

## Result

9 of 10 checks passed. 1 Low finding open.

## Checks

10 checks run: all filters, reset, keyboard tab order, visible focus ring, guided tour with double Next, Escape exit, focus return, browser Back, filter combinations, empty searches.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| P-01 | Low | open | Report page changes are not kept in the browser URL or history. After moving to another page, the browser Back button leaves the app (about:blank); the left page rail is the only way back. |

## What I tried

Tabbed through the first 12 controls (every stop showed a solid 3px focus outline). Selected Follow Up (45 assigned) and Completed (80 assigned), then reset to All data (158 assigned). Ran the guided tour from page 1: a double click on Next advanced to page 3, Escape closed the tour and returned focus to Start demo tour. Searched with no match on Audit vs Fact and Rep Performance. Used browser Back while on Org Rollup. Evidence: _screenshots/horde-2027-01-02/action-probe.json.
