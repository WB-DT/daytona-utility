# Newbie pass — MVGO Catalog Counts

## Result

8 of 8 checks passed. No findings open.

## Checks

8 checks run: first screen, four pages, filter labels, reset filters, export search empty state, guide table, CSV download, load-error help text.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| N-01 | Low | fixed | The load-error help tells users to open the page through the Local App Shelf at http://127.0.0.1:4460/, but the shelf runs on port 4440. Following the help links to a dead address. |

## What I tried

Opened the local visual report at http://127.0.0.1:4440/mvgo/index.html at 1440 x 1000. Read the first screen (Total Catalog Count 92, 19 Dec 2026 - 1 Jan 2027, ACT 69 / Manual 23, 28 reps). Opened Overview, Leaderboard, Data Export and Activity Guide; every filter has a visible label and an "All ..." first choice; Reset filters is obvious; export search with no match shows "No records match the current filters and search text." and disables Download CSV. The guide table explains every activity type. Aborted test-data.json to read the load-error help text and found the wrong port. Evidence: _screenshots/horde-2027-01-02/mvgo-probe.json.

Fixed 2027-01-01: the load-error help now points to http://127.0.0.1:4440/ and no longer shows 4460. Verified with test-data.json blocked: the error box shows the 4440 shelf address. Evidence: _screenshots/horde-2027-01-02/mvgo-fix-verify.json.
