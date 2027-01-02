# Power pass — MVGO Catalog Counts

## Result

9 of 10 checks passed. 1 Low finding open.

## Checks

10 checks run: all pages, date window, branch filter, filter options, export pagination, CSV download, keyboard tab order, focus outline, reset, refresh state.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| P-01 | Low | open | Page, filters, export search and export page are not kept in the URL or saved state. Refresh always returns to Overview and resets the filters, search and page number. |

## What I tried

Checked all 10,243 rows load (default window 92 records, 28 reps). Changed Branch to Daytona (84 records, 24 reps), reset, opened Data Export (Page 1 of 2, 50 rows), moved to Page 2 (51-92 of 92), ran a search with no match, and downloaded the CSV: mvgo-catalog-2026-12-19_to_2027-01-01.csv, 38,407 bytes, 93 lines (header + 92 rows) with a clean 13-column header. Tabbed through 12 controls; focus moved through nav, filters, reset and page content. Reloaded from the Activity Guide page: it returned to Overview. Evidence: _screenshots/horde-2027-01-02/mvgo-probe.json.
