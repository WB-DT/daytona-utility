# Mobile pass — Action Tracker

## Result

8 of 8 checks passed. No findings open.

## Checks

8 checks run: 390 x 844 layout, 320 x 568 layout, horizontal overflow, page navigation, guided tour fit, console errors, visible touch targets, screenshot.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| M-01 | Medium | fixed | At 390 and 320 px, 26 visible controls are smaller than 44 x 44 px: page rail buttons 40 px high, Start demo tour 33 px, Sign in to Dataverse 32 px, Guided demo 32 px, all filter selects 30 px, Reset filters 28 px, and table sort buttons 15 px high. |

## What I tried

Opened the demo at 390 x 844 and 320 x 568 with touch enabled. Both widths had 0 horizontal overflow and no console errors. The page rail stays visible and the guided tour bar fits inside 390 px (374 px wide, 174 px tall, no extra overflow). Tapped through Summary, Audit, Rep Performance, How to Use and back to Summary; opened the tour at 390 px. Measured every visible button, link, select and input: 26 were under 44 x 44 px at 390 px, and 26 at 320 px. Screenshot: _screenshots/horde-2027-01-02/action/mobile390.png. Evidence: _screenshots/horde-2027-01-02/action-probe.json.

Fixed 2027-01-01: at widths up to 1020 px, page rail buttons, Start demo tour, header buttons, filter selects, Reset filters, table sort buttons, search inputs, guide links and tour bar buttons are at least 44 x 44 px; the skip link is min-height 44 px. Re-measured every visible control on all 7 pages plus the open tour bar: 0 controls under 44 x 44 px at 390 x 844 and 320 x 568, and 0 horizontal overflow. Evidence: _screenshots/horde-2027-01-02/action-fix-verify.json.
