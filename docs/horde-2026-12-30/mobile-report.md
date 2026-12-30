# Mobile report — Performance Review Portal (persona: app-horde-mobile)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Viewports: 390 × 844 (portrait, touch), 844 × 390 (landscape), 320 × 568 (small phone).
- Data: built-in sample employees and demo prior review; Microsoft sign-in and PDF parsing stubbed. Read-only pass.
- Production re-run: 2026-12-30 · `https://wb-dt.github.io/daytona-utility/PerformanceReviewPortal.html` · build `v525.42-completed-review-id` · core `?v=525.48` · CSS `?v=525.38` · v525 JS `?v=525.37`. Read-only pass; MSAL/PDF stubbed.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| MB-01 | UI | Medium | Floating Tools button at 390 × 844 | 1. Open the portal at 390 × 844. 2. On Step 1 scroll to Employee Full Name. 3. Go to Step 2 and scroll to the "Why some KPIs may be blank" help box. 4. Go to Step 3 and scroll to the feedback textareas. | The floating Tools button does not cover form fields or text. | The fixed 96 × 44 Tools button (bottom right) sits over the right side of the Employee Full Name select on Step 1, over the words in the KPI help box on Step 2, and over the right edge of the feedback textarea on Step 3. | `_screenshots/portal-horde-2026-12-30/mobile-panel1-390.png`, `mobile-panel2-390.png`, `mobile-panel3-390.png` (portrait 390 × 844) |
| MB-02 | UX | Medium | Start Over missing from phone header | 1. Open the portal at 390 × 844. 2. Look at the header actions. 3. Open the Tools menu. | **Start Over** is reachable on a phone with the same label as on desktop. | `#ultra-start-over` is hidden. The phone header shows only Save review, Saved reviews and Completed reviews. The Tools menu lists `Reset local data` but no Start Over. | probe tag `MOBILE_PANEL2_TOOLS_OVERLAP` (`startOverVisible:false`, `headerButtons`, `menuItems`) |
| MB-03 | UI | Low | Saved reviews dialog button height | 1. At 390 × 844 open **Saved reviews**. 2. Measure the buttons. | All dialog buttons are at least 44 × 44 px. | **Close** is 61 × 44, but **Start next month** is 160 × 39 (below 44 px height). | audit tag `MOBILE_DRAFTS_DIALOG`; `_screenshots/portal-horde-2026-12-30/mobile-drafts-390.png` (390 × 844) |

## Coverage

| Check | Tried | Result |
|---|---|---|
| First screen fits at 390 × 844 | Yes | Pass — 0 horizontal overflow |
| Fits at 320 × 568 | Yes | Pass — 0 horizontal overflow on Step 1, Step 2, Step 3 |
| Fits at 844 × 390 landscape | Yes | Pass — 0 horizontal overflow |
| Touch targets on Step 1 (22 visible controls) | Yes | Pass — 0 controls under 44 px |
| Touch targets in viewport on Step 2 | Yes | Pass — 0 visible controls under 44 px (hidden off-screen paragraph mirrors excluded); table scrolls inside `.sbs-scroll` (343 px client / 765 px content at 390) |
| Touch targets on Step 3 | Yes | 1 control flagged: `#ack-checkbox` is 20 × 44 px; it sits inside a label whose text is the tap area. Logged as an observation only. |
| Wide KPI table | Yes | Pass — scrolls horizontally inside its own wrapper; page itself does not scroll sideways |
| Fixed header and bottom Next button | Yes | Pass — at the bottom of Step 2 the Next button sits at y 674–718 within the 844 viewport, clear of the 143 px fixed header |
| Saved reviews dialog | Yes | Pass for fit — full-screen 390 × 844, Close visible and 61 × 44; button target logged in MB-03 |
| Tools menu | Yes | Pass — opens 340 × 312 at y 402–714, inside the viewport, closes on outside tap |
| Rotation 390 × 844 → 844 × 390 → 390 × 844 | Yes | Pass — stays on Step 2; chosen rating `BE` kept |
| Floating Tools button overlap | Yes | Fail — MB-01 |
| Start Over on phone | Yes | Fail — MB-02 |
| On-screen keyboard covering a field | No | Not tested — no soft keyboard in headless Chromium |
| Text size 200% on phone | No | Not tested separately; browser reflow at 200% (720 × 450) was checked in the accessibility pass |

## Top 3 screens that need the most work

1. **Step 1 (390 × 844)** — Tools button covers part of the Employee Full Name select (MB-01).
2. **Step 2 and Step 3 (390 × 844)** — Tools button covers help text and feedback textareas (MB-01); the phone header has no Start Over (MB-02).
3. **Saved reviews dialog (390 × 844)** — "Start next month" is 39 px high (MB-03).

## Production re-run after fixes (2026-12-30)

### Fix status

| ID | Status | Evidence from the production re-run |
|---|---|---|
| MB-01 | **Fixed** | At 390 × 844 the Tools button is at x309 y8, 69 × 44, inside the header band (header bottom 151); 0 overlaps on Step 1, Step 2 and Step 3. At 320 × 568 it is at x239 y8, 69 × 44; overflow 0. At 844 × 390 Step 2 and Step 3 stay on page 2/3 with overflow 0. |
| MB-02 | **Fixed** | Tools menu at 390 × 844 is 340 × 362 at y60, inside the viewport, and lists **Start Over** as the first item (317 × 44). It opens the native confirm "Clear this review and start over? Unsaved changes will be lost."; dismissing keeps the form state. The header does not show Start Over on phones (expected; it is in Tools). |
| MB-03 | **Fixed** | Saved reviews dialog at 390 × 844: full-screen 390 × 844, **Close** 61 × 44, **Start next month** 160 × 44. At 320 × 568: **Close** 54 × 44, **Start next month** 160 × 44. |
| MB-04 | **Open (new)** | At 390 × 844 the other Tools menu items A−, A+, 100%, Power BI Metrics, Reset local data, Theme and Sign out are 40 px high (widths 83–317 px). Start Over is 44 px and Review archive is 46 px. |

### Remaining findings (open)

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| MB-04 | UI | Low | Tools menu item height (390 × 844) | 1. Open the portal at 390 × 844. 2. Open the Tools menu. 3. Measure each item. | Every menu item is at least 44 × 44 px. | A−, A+, 100%, Power BI Metrics, Reset local data, Theme and Sign out are 40 px high. Start Over is 44 px; Review archive is 46 px. | `_screenshots/portal-horde-2026-12-30/recheck-mobile-tools-menu-open.png`; probe `menuItems` / `menuItemsLater`; `.v85-tools-menu .header-action` still sets `min-height: 40px !important` |

### Re-run coverage

| Check | Tried | Result |
|---|---|---|
| First screen fits at 390 × 844 | Yes | Pass — overflow 0 |
| Fits at 320 × 568 | Yes | Pass — overflow 0 on Step 1, Step 2 and Step 3 |
| Fits at 844 × 390 landscape | Yes | Pass — overflow 0; Step 2 stays on page 2 and Step 3 stays on page 3 |
| Tools button band and overlap on Step 1, Step 2, Step 3 | Yes | Pass — in header band, 0 overlaps at 390 and 320 |
| Start Over on phone | Yes | Pass — in Tools menu, 317 × 44, confirm prompt appears |
| Tools menu fit and outside tap | Yes | Pass — menu fits viewport at y60; tapping outside closes it (`before: true`, `after: false`) |
| Rotation 844 × 390 → 320 × 568 | Yes | Pass — Step 3 state kept (`activePage=3`), then 320 layout fits |
| Saved reviews dialog button heights | Yes | Pass — MB-03 fixed at 390 and 320 |
| Touch targets on Step 1 and Step 2 | Yes | Pass — visible panel controls meet targets; the 22 px wide off-screen paragraph mirror textareas seen in the first pass are excluded as before |
| Touch targets on Step 3 | Yes | Observation only — `#ack-checkbox` is 20 × 44 px inside a label whose text is the tap area (same as the first pass) |
| Tools menu item heights | Yes | Fail — MB-04 (40 px high items) |
| On-screen keyboard; text size 200% on phone | No | Not tested — no soft keyboard; phone text zoom not tested separately |

Evidence screenshots: `recheck-mobile-step1-tools-band.png`, `recheck-mobile-step2-tools-band.png`, `recheck-mobile-step3-tools-band.png`, `recheck-mobile-tools-menu-open.png`, `recheck-mobile-saved-reviews-390.png`, `recheck-mobile-saved-reviews-320.png` in `_screenshots/portal-horde-2026-12-30/`.

### Top 3 phone items after re-run

1. **Tools menu (390 × 844)** — make A−, A+, 100%, Power BI Metrics, Reset local data, Theme and Sign out at least 44 px high (MB-04).
2. **Step 1, Step 2, Step 3 Tools button** — fixed and verified; keep the header-band position at 390 and 320 px.
3. **Saved reviews dialog** — fixed and verified; Start next month and Close are 44 px high at 390 and 320 px.
