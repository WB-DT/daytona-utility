# Mobile pass — MVGO Catalog Counts

## Result

7 of 8 checks passed. 1 Medium finding open.

## Checks

8 checks run: 390 x 844 Overview, Leaderboard and Data Export layout, 320 x 568 layout, table scroll, horizontal overflow, touch targets, console errors, screenshot.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| M-01 | Medium | open | At 390 and 320 px, 13 visible controls are under 44 x 44 px high: page rail buttons 38 px, all seven filter selects 36 px, Reset filters 36 px, and the skip link 41 px. |

## What I tried

Opened the report at 390 x 844 and 320 x 568 with touch enabled. Both widths had 0 horizontal overflow; the page rail stays visible; filter selects and Reset filters wrap inside the screen. Measured every visible button, link, select and input: 13 were under 44 x 44 px at 390 px, and 13 at 320 px. Opened Leaderboard and Data Export; tables scroll inside their wrappers. Console errors: 0. Screenshot: _screenshots/horde-2027-01-02/mvgo/mobile390-export.png. Evidence: _screenshots/horde-2027-01-02/mvgo-probe.json.
