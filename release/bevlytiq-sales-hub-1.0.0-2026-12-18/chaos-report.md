# Chaos report — BevLytiq Sales Hub

Persona: chaos tester (`app-horde-chaos`). Round-4 build (T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28): `1.0.0-dataverse-2026-12-18`, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` (196,824 bytes). Round-3 build (findings below were recorded there, 2026-12-18): sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3` (195,018 bytes). Run: local static server, headless Chromium, 1440 x 900 and 390 x 844, demo mode, fictional sample data. Date: 2026-12-18 (round 3); 2026-12-27 (round 4).

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| CH-1 | Bug | Medium | Data validation | Phone 390 x 844 -> Pipeline -> NYC Health + Hospitals -> Consumables **Add** -> Product "NegMobile", Unit price `-5`, Minimum per month `-100` -> Add | Negative prices are rejected or clamped to 0 (the desktop inline table already clamps with `Math.max(0, ...)`) | Before this round the mobile dialog stored `unitPrice: -5, minMonthly: -100`. | Probe: stored pricing `[{"desc":"NegMobile","unitPrice":-5,"minMonthly":-100}]`. **Fixed:** `ACT.savePr` now clamps both values to >= 0. New test: `mobile: Add consumable clamps negative price and minimum to 0`. |
| CH-2 | UX | Low | Browser history | Open a deal, press browser Back | Return to the list | Back leaves the app to about:blank (no history entries). | Probe: URL became `about:blank`. **Later/design (T10); not fixed.** |
| CH-3 | Content | Low | Long input | New opportunity with a 500-character account name | Long input is handled without breaking layout | Saved at full length in demo (import/live sanitising caps names at 120); the page did not scroll sideways; the title is clipped in the header (scroll width 7,860 px vs 1,164 px box). | Probe: `docOverflow=0`, `h1 [7860,1164]`. **Info only; no fix needed for layout.** |

## What was rejected or handled cleanly
- **Blank / whitespace account name:** Create shows "Add the account name first" and moves focus to Account name; dialog stays open. Same for a whitespace-only name.
- **Blank task:** Add task shows "Say what needs to happen" and focuses the title field.
- **Malformed import:** `{` -> "That is not valid JSON", dialog stays open. Wrong shape `{}` -> "No opportunities found in that file".
- **HTML/XSS:** `<b>bold</b> & <img src=x onerror=...>` in Contact and a crafted import with `<img>`/`<svg>` in account, contact and task titles did not create image elements or run code (`window.__xss*` all undefined); the app renders text with escaping.
- **Double click:** double-clicking Create made 1 deal; double-clicking Add task made 1 task.
- **Negative inline quote price:** `-5` -> clamped to 0 on blur. **Huge price:** `999999999999` accepted, no sideways page scroll, quote table 808 px wide in an 808 px box.
- **Long task title:** 400 characters saved; cleared due date falls back to today; page does not scroll sideways.
- **Empty states:** Accounts and Pipeline search for `zzzz` show "0 accounts..." / "0 deals shown" (list: "No deals match.").
- **Blocked localStorage (app only, no test stub):** the app still loads demo data and renders Today with no uncaught error (the only error seen in an earlier probe came from the test helper's sessionStorage stub).
- **Impossible date:** the native date input rejects 31 February, so it cannot be injected through the form.
- **Console:** 0 uncaught errors in every chaos flow except none after the fix.

## Not tried
- Slow 3G / offline network throttling and real token expiry (the suite covers stale copy, rejected writes -> outbox -> Retry, and flush after re-sign-in; real network behaviour needs the live tenant).
- Two-tab races (not implemented; see `signin-report.md`).

## Three inputs that must be rejected or cleaned before release
1. Negative consumable price / minimum on the phone dialog — **fixed** (clamped to 0, tested).
2. Malformed or wrong-shape backup JSON — already rejected with a plain message.
3. Blank or whitespace-only account/task names — already rejected with focus on the field.
