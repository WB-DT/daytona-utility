# Newbie pass — BevLytiq Sales Hub

## Result

7 of 8 checks passed. 1 Low finding open.

## Checks

8 checks run: first screen, signed-out prompt, nav buttons, Help dialog, Pipeline empty search, deal screen, Data connection access, labels and headings.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| N-01 | Low | open | Sales acronyms MRR, TCV, BSA and OCS appear on Today and deal screens without definitions. Help explains deal stages and shortcuts but does not spell out these terms. |

## What I tried

Opened the published build (release/daytona-utility-main/BevLytiq_Sales_Hub.html, sha256 c517aa5b..., 232,574 bytes) at 1440 x 900 with a fake Microsoft session and stubbed Dataverse data. Read the first screen, checked the signed-out prompt, opened every main tab, opened Help and shortcuts, searched Pipeline with a missing term (columns now say "No deals match"), and opened deal NYC Health + Hospitals. The signed-out screen clearly says "Not connected" and offers "Sign in to Dataverse". Evidence: _screenshots/horde-2027-01-02/bev-probe.json.
