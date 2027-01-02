# Mobile pass — BevLytiq Sales Hub

## Result

8 of 8 checks passed. No findings open.

## Checks

8 checks run: 390 x 844 Today, Pipeline and deal layout, 320 px overflow, touch targets at 390, mobile axe on Today and deal, rotation across 760 px, console errors, screenshot.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |

No findings opened in this pass.

## What I tried

Opened the live-stub build at 390 x 844 with touch enabled. Today, Pipeline (5 cards) and a deal all had 0 horizontal overflow; 320 px also had 0 overflow. Every visible control on Today, Pipeline and the deal was at least 44 x 44 px. Axe on mobile Today and the mobile deal had 0 WCAG A/AA violations. Rotating to 844 x 390 switched to the desktop shell, and rotating back to 390 x 844 kept Pipeline with its 5 cards. Console errors: 0. Screenshot: _screenshots/horde-2027-01-02/bev/mobile-deal.png. Evidence: _screenshots/horde-2027-01-02/bev-probe.json.

Re-ran after the 2027-01-01 fixes: mobile Today and a mobile deal at 390 x 844 have 0 WCAG A/AA violations and 0 horizontal overflow (viewport, document and body width 390 px), and the Playwright suite mobile overflow, touch-target and heading tests passed in the 55/55 run. Evidence: _screenshots/horde-2027-01-02/bev-fix-verify.json.
