# Power pass — BevLytiq Sales Hub

## Result

10 of 10 checks passed. No findings open.

## Checks

10 checks run: keyboard tab order, visible focus ring, all main tabs, Pipeline search, deal open, in-app Back, browser Back, Help, signed-out state, console errors.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| P-01 | Low | fixed | Browser Back does not return to the previous in-app view. After opening a deal, Back leaves the app for about:blank; the in-app Back button returns to the list. |

## What I tried

The suite tests/bevlytiq-sales-hub.spec.js passed 55/55 in 33.9 s. My probe checked focus outlines on the first tab stops, opened Pipeline, searched with no match, opened NYC Health + Hospitals, and pressed browser Back: the URL changed to about:blank and the app closed. In-app navigation returned to Today and other tabs normally. Evidence: _screenshots/horde-2027-01-02/bev-probe.json.

Fixed 2027-01-01: desktop and phone view state is kept in the URL as query parameters (`dtab`, `deal`, `otab`, `dacct`, `mtab`, `mdeal`, `macct`), and each in-app navigation or deal open adds a history entry. In the probe, opening Pipeline then NYC Health + Hospitals gave `?dtab=pipe` and `?dtab=pipe&deal=OPP-26-1002`; browser Back returned to Pipeline inside the app (`?dtab=pipe`, heading Pipeline), Forward returned to the deal, and a reload kept the deal open. Evidence: _screenshots/horde-2027-01-02/bev-fix-verify.json.
