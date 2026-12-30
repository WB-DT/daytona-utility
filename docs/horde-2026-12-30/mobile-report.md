# Mobile report — Performance Review Portal (persona: app-horde-mobile)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Viewports: 390 × 844 (portrait, touch), 844 × 390 (landscape), 320 × 568 (small phone).
- Data: built-in sample employees and demo prior review; Microsoft sign-in and PDF parsing stubbed. Read-only pass.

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
