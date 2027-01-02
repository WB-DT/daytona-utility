# Chaos pass — MVGO Catalog Counts

## Result

6 of 6 checks passed. No findings open.

## Checks

6 checks run: reversed custom dates, empty export search, rapid pagination, download disabled with no rows, failed data load, filter combinations.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| C-01 | Low | fixed | Custom range accepts a reversed range: From 20 Dec 2026 and To 1 Dec 2026 gives zero records, shows the backwards label "20 Dec 2026 – 1 Dec 2026", and gives no warning that From is after To. |

## What I tried

Selected Custom range, set From 2026-12-20 and To 2026-12-01: the filter status became "No records match the current filters for 20 Dec 2026 – 1 Dec 2026.", the window chip showed "0 records · 20 Dec 2026 – 1 Dec 2026", and all KPIs showed 0 with no validation message. Export search "zzzz no record" showed the empty-state row, disabled Download CSV and kept Page 1 of 1. Next/Previous pagination worked and disabled buttons at the ends. Aborting test-data.json showed the load error box and "Data not loaded." status. Evidence: _screenshots/horde-2027-01-02/mvgo-probe.json.

Fixed 2027-01-01: a reversed custom range now shows the warning "From date is after To date. Choose a From date on or before the To date." The window chip says "Check custom dates", the filter status says no records are shown, and the export note says "Invalid date range" instead of showing backwards dates. The warning clears on Reset. Evidence: _screenshots/horde-2027-01-02/mvgo-fix-verify.json.
