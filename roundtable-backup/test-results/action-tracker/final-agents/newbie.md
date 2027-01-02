# Newbie pass — Action Tracker

## Result

8 of 8 checks passed. No findings open.

## Checks

8 checks run: first screen, all 7 pages, filters, reset, guided tour, empty search states, page guide, local-demo sign-in label.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| N-01 | Low | fixed | The local demo shows a "Sign in to Dataverse" button next to the "Local test data" badge, while the guide says the demo does not sign in. A new user may think sign-in is needed to see data. |

## What I tried

Opened the local demo at http://127.0.0.1:4440/action-tracker/index.html?demo=1 at 1440 x 900. Read the first screen before clicking. Opened all seven pages from the left rail, changed the Action and Effective Action filters, reset filters, searched for a missing rep on Audit vs Fact and Rep Performance, opened the guided tour, and read the How to Use page. Empty searches show clear messages: "No audit rows match this filter or search." and "No reps match these filters or search." Evidence: _screenshots/horde-2027-01-02/action-probe.json.

Fixed 2027-01-01: in demo mode the Sign in to Dataverse button is hidden and the badge now reads "Local test data · no sign-in needed". The visible top bar no longer shows "Sign in to Dataverse". Evidence: _screenshots/horde-2027-01-02/action-fix-verify.json.
