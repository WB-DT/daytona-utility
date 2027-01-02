# Debug pass — MVGO Catalog Counts

## Result

8 of 8 checks passed. No findings open.

## Checks

8 checks run: Playwright suite 10/10, all four pages render, CSV download, export pagination, export search empty state, failed data load, mobile console, desktop console.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |

No findings opened in this pass.

## What I tried

The existing Playwright suite (tests/mvgo-catalog.spec.js) passed 10/10 in 6.7 s on release/mvgo-catalog. My probe loaded all four pages with 0 page or console errors: Overview, Leaderboard (28 rows), Data Export (50 rows on page 1 of 2) and Activity Guide (6 rows). CSV download produced mvgo-catalog-2026-12-19_to_2027-01-01.csv (38,407 bytes, 93 lines, 13 columns on the header). Export search with no match shows the empty state and disables Download CSV. Failed data load shows the error box, "Data not loaded." and the window chip "Data not loaded". The load-error help port is recorded under the Newbie pass. Evidence: _screenshots/horde-2027-01-02/mvgo-probe.json.

Re-ran after the 2027-01-01 fixes: Playwright tests/mvgo-catalog.spec.js passed 10/10 (5.8 s) and the desktop and mobile probes recorded 0 console or page errors. Evidence: _screenshots/horde-2027-01-02/mvgo-fix-verify.json.
