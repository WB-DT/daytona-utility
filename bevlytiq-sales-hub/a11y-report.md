# Accessibility report — BevLytiq Sales Hub

Adapted from `addyosmani/agent-skills` (skill `accessibility-engineering`); target level WCAG 2.2 AA. App: `release/daytona-utility-main/BevLytiq_Sales_Hub.html`, build `1.0.0-dataverse-2026-12-18`. Round-4 build (T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28): 196,824 bytes, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`. Round-3 build (findings below were recorded there, 2026-12-18): 195,018 bytes, sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`. Date: 2026-12-18 (round 3); 2026-12-27 (round 4); 2026-12-28 (review pass); 2026-12-28 (touch-target review).

**Final build (2026-12-28):** sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`, 196,824 bytes. Test run for this review: 29 passed (14.3 s); the fix round had 29 passed twice (13.1 s, 13.7 s). The app hash did not change during the review; a temp spec copy was used to check the old markup, then deleted.

**No live tenant test was run.** axe and DOM checks here run against the demo build with fake fixtures and a stubbed Dataverse. L1-L5 need a real tenant and are not covered here.

## Tool results
- **axe-core** ^4.14.1 via Playwright, WCAG tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
  - Probe (12 states): demo desktop Today, Pipeline, deal, New opportunity, Settings, Help, Data connection, command palette; demo mobile 390 px Today, Data connection, Pipeline; live (stubbed) Today.
    - Before this round: 1 **serious** `label-content-name-mismatch` on every mobile state (`.av` button).
    - After round 3: **0 violations of any impact in all 12 states**.
    - Re-run on the round-4 build (2026-12-27): **0 WCAG A/AA violations in all 12 states**. Best-practice `region` (moderate, 1 node) notes the `#desk` wrapper on desktop states and the `#mob` wrapper on phone states; not a WCAG A/AA failure, noted.
  - Best-practice probe (`heading-order`, `page-has-heading-one`, `landmark-one-main`, `label-content-name-mismatch`): desktop Today, Pipeline, Accounts, Approvals, Price book and deal (Overview, Quote, Agreement); mobile Today, Pipeline, deal and the Edit details dialog. Before: `heading-order` on desktop Today/Approvals/Price book/deal; `page-has-heading-one` and `landmark-one-main` on mobile Today/deal. After: clean except best-practice `region` on the `#desk` and `#mob` wrappers (re-checked on the round-4 build: 1 node each); `region` is not a WCAG A/AA failure and is noted, not counted as open.
  - Suite tests: `axe smoke on the demo page: no serious or critical WCAG A/AA violations` (desktop demo); `mobile axe and headings...` (mobile Today and an open mobile deal: three best-practice rules zero + WCAG A/AA/2.2 serious/critical zero); `desktop headings...` (Today, Pipeline, Accounts, Approvals, Price book: `heading-order` zero).
- **pa11y** 9.1.1: not run (needs its own Puppeteer Chrome download); axe was used instead.
- Axe is a smoke test, not proof of conformance.

## Manual checks (run this round)
| Check | Result |
|---|---|
| Keyboard order and visible focus ring | Desktop: 50 unique tab stops; mobile 390 px: 26 unique stops; all visible stops have a visible outline (computed `solid 2px`). Order matches the visual order. |
| Escaping dialogs, focus move, trap, return | Settings, Data connection, New opportunity and command palette: focus moves in on open, Tab/Shift+Tab stay inside and wrap, Escape closes and returns focus to the opener. Automated tests exist for Data connection, New opportunity and palette. |
| Headings by screen | Desktop Today/Pipeline/Accounts/Approvals/Price book: one `h1`. Deal page (Overview, Quote, Agreement): one `h1` (probe). Card titles are `h3` with `aria-level="2"`, so the outline steps h1 -> h2 with no gap. Mobile Today: one `h1` (top-bar title), greeting `h2`, cards at level 2. Mobile Pipeline/deal: one `h1` (top-bar title). Verified by axe + probe + suite tests. |
| Landmarks | Desktop has `<aside>` + `<main>`; mobile body is `<main>`. |
| Reduced motion (640 px, `prefers-reduced-motion: reduce`) | No animation or transition longer than 0.1 s (max 0.01 s); only a 120 ms toast animation exists and is 0.01 s under reduced motion. |
| 200 % zoom width (640 px) and 320 px | No sideways scroll on Today (390: 0; 320: 0; 640: 0); Pipeline, Accounts, Approvals and deal: 0 at 390, 320 and 640. |
| Contrast | axe `color-contrast` reported 0 violations across the 12 probe states (automated check of rendered text; not a hand measurement, banner states other than demo/live not measured). |
| Screen reader | Not run with a real screen reader (NVDA/Narrator/VoiceOver). Names/roles were checked with axe and DOM checks only. |
| Touch targets | Round 4 probe at 390 x 844 and 320 x 568: **0 visible controls under 44 x 44 px** in the phone shell on Today, Pipeline, deal, Accounts, Account detail and Approvals, and in the More and Edit details sheets at 390 px. Sizes: pill 83 x 44, avatar 44 x 44 (circle stays 30 px), Back 44 x 44, Mark done 44 x 44 (circle stays 24 px), chips 70 x 44, Add 68 x 44, Edit details 97 x 44, stepper 44 x 44, price input 104 x 44, title button 215 x 68. Suite test `mobile touch targets: phone views and sheets are at least 44 x 44 px`. Review pass 2026-12-28: re-probe on the same screens 0 controls under 44 x 44 px; Quick add, Log activity, Import and Data connection sheets 0; flagged outside T7's list: Settings sheet role buttons 45 x 34 / 77 x 34 and Guided switch 266 x 20, New opportunity checkbox 17 x 18, Mark as lost checkbox 18 x 18. Flag-fix pass 2026-12-28 (user asked to fix those flags): probe at 390 px 0 controls under 44 x 44 px in the Settings sheet (role buttons 45 x 44 / 77 x 44, Guided switch 266 x 44), Quick add (4 controls), New opportunity (8 controls; `#mx-q` 44 x 44, 18 px box, label row 44 px), deal More (10 controls) and Mark as lost (6 controls; `#mx-lw` 44 x 44, 18 px box, label row 44 px); desktop above 600 px unchanged. Touch-target review 2026-12-28: on a copy with the old checkbox markup (`#mx-q` 17 x 18 px) the extended test fails at the New opportunity sheet, so the rule catches the old build; the test's two toggle assertions also pass on that copy (a click on the wrapping `<label>` toggles the input), so they guard the toggle, not the target size. Current build: 0 controls under 44 x 44 px on every sheet the test opens; suite 29 passed (14.3 s). |

## Findings

| ID | Type | Severity | Rule / check | Element | Status / fix | Checked by |
|---|---|---|---|---|---|---|
| A1 | A11y / UX | Low | Visible state text | `#mob .mtop .sync` (round 3: dot only, state in `aria-label`; demo has no banner) | **Fixed (round 4, user approved T5):** the pill shows the status label text: "Demo data" in demo mode and "Dataverse live" in live mode (other states show their label too). Box 83 x 44 at 390 and 320 px. | Tests `demo pill: desktop and phone show the visible label "Demo data", and the phone pill shows the live state` and `mobile 390 px: ...`; probe |
| A2 | A11y | Medium | Dialog focus move, trap, return | `modal()` / `closeM()` | **Fixed earlier** - focus moves to first input or primary action, Tab wraps inside `.dlg`, Escape returns focus. | Keyboard tests |
| A3 | A11y | Low | Touch target 44 px | Round 3: sync pill 24 x 24, avatar 30 x 30, Mark done 24 x 24, Back 26 x 40, stage chips 34 high, deal Add/Edit 32 high; probe also found title buttons 22 high, stepper 40 x 40, price input 40 high, `.btn` 38 high, tel links 19 high, and at <=600 px modal chips 34, inputs 42, buttons 38 | **Fixed (round 4, user approved T7):** CSS-only 44 x 44 px minimum on phone (`#mob` and `@media (max-width:600px)`); avatar circle stays 30 px, Mark done circle stays 24 px. Probe: 0 controls under 44 x 44 px. | Probe bounding boxes + test `mobile touch targets: phone views and sheets are at least 44 x 44 px` |
| A4 | A11y | Medium | WCAG 2.5.3 `label-content-name-mismatch` (axe serious) | `#mob .av` (avatar button showing "JR", `aria-label="Settings"`) | **Fixed:** `aria-label="JR, Settings"`. axe 0 violations on mobile; name contains visible text. | axe + test `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` |
| A5 | A11y | Medium | Heading hierarchy (`heading-order`, `page-has-heading-one`; WCAG 1.3.1 / 2.4.6) | Top-bar title was `h2`; mobile Today greeting `h1`; deal/Pipeline without `h1`; card titles mixed `h2`/`h3` | **Fixed:** mobile top-bar title `h1`, greeting `h2`, CSS accepts `h1`/`h2`, card `h3` exposed as level 2 (`aria-level="2"`). Every screen has one `h1` and ordered headings. No pixel change. | axe + tests `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` and `desktop headings: each main screen has one h1 and no skipped heading level`; deal page via probe |
| A6 | A11y | Low | Best-practice `landmark-one-main` | Mobile body was `<div class="mbody">` | **Fixed:** `<main class="mbody" id="m-body">`. No pixel change. | axe + mobile test |

## What changed in the HTML (round 3)
- Mobile top-bar avatar `aria-label` includes the visible initials.
- Mobile top bar title uses `<h1>`, Today greeting `<h2>`; CSS rules changed from `.mtop h2` to `.mtop h1,.mtop h2` and `.mhi h1` to `.mhi h1,.mhi h2` so both sizes stay identical.
- Mobile `<div class="mbody">` becomes `<main class="mbody">`; 21 card titles keep their `<h3>` tag and gain `aria-level="2"`.
- Desktop screens already had one `h1` per page; they now pass `heading-order` because card titles are level 2. No desktop DOM text or class changed.
- Verification: 7 screenshot pairs (desktop Today, Pipeline, Price book, deal; mobile Today, Pipeline, deal) are **byte-identical** before and after these edits, and the axe probe shows 0 violations in 12 states.

## What changed in the HTML (round 4, user-approved T5-T7)
- `syncPill()` renders the visible status label in every state (`connStatusLabel()`); the demo branch takes its visible text and aria-label from `esc(st)` (review pass 2026-12-28); demo mode shows "Demo data" on desktop and phone; title "Sample data saved in this browser on this device. Use Export data to back it up. Click for data connection and Dataverse sign-in."; `aria-label="Data connection: Demo data"`.
- CSS only: `#mob` rules give the pill, Back, Mark done, avatar, title buttons, `.btn`, stage chips, stepper buttons, price input and tel links at least 44 x 44 px; `@media (max-width:600px)` rules give modal chips 44 px, modal inputs and selects 44 px high (textareas keep auto height; review pass 2026-12-28) and buttons min-height 44 px. Avatar: 44 x 44 box with a 7 px transparent border clipped to the padding box (circle stays 30 px). Mark done: 44 x 44 box with a `::before` 24 px circle. Removed inline `style="border:0"` on the phone avatar. Flag-fix pass 2026-12-28 (at <=600 px only): modal `.seg button` height 44 px, modal `.sw` min-height 44 px, and the two dialog checkboxes use a 44 x 44 px input over an 18 x 18 px box (`label.chk` + `<i>`, CSS tick, focus outline).
- Top bar stays 69 px high; no sideways scroll at 390, 320 or 1440 px. The phone title has less width (223 px at 390, 153 px at 320) and truncates with an ellipsis.
- Verification: axe probe 12 states 0 WCAG A/AA violations (best-practice `region` on `#desk`/`#mob` only); touch-target probe 0 controls under 44 x 44 px; suite tests `mobile touch targets: phone views and sheets are at least 44 x 44 px` and `demo pill: ...`.

## Top 3 fixes
1. Run a real screen-reader pass (NVDA or VoiceOver) on desktop and phone before rollout; not run here.
2. Optional: remove the best-practice `region` note by wrapping the desktop header and the phone top bar in landmark regions (not a WCAG A/AA failure).
3. Keep the 44 px rule when adding phone controls: add new controls to the `mobile touch targets: phone views and sheets are at least 44 x 44 px` test, and add a size check beside its toggle assertions so the fix itself is guarded.

A1, A2, A3, A4, A5 and A6 are fixed (A4-A6 in round 3; A1 and A3 in round 4 after the user approved T5-T7).