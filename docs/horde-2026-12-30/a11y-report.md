# Accessibility report — Performance Review Portal (persona: app-horde-a11y)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Method: Chromium headless accessibility tree checks, keyboard-only focus walk, 200% zoom reflow check (720 × 450 CSS px), reduced-motion emulation. No real screen reader (NVDA/VoiceOver) was used.
- Production re-run: 2026-12-30 · `https://wb-dt.github.io/daytona-utility/PerformanceReviewPortal.html` · build `v525.42-completed-review-id` · core `?v=525.48` · CSS `?v=525.38` · v525 JS `?v=525.37`. Read-only pass; MSAL/PDF stubbed.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| AY-01 | A11y | Medium | Page landmarks | 1. Load the portal, open the workspace. 2. Check the landmark elements on Step 1 and Step 3. | The main content sits inside a `<main>` landmark. | `main` = 0, `nav` = 1, `header` = 2. Main content is `div#main-app`. A screen-reader user cannot jump to the main region. | probe tag `P3_CLEAN_A11Y` (`landmarks: {main:0, nav:1, header:2}`); `PROBE_PANEL1` |
| AY-02 | A11y | Low | Heading outline on Step 3 | 1. Fill Step 1 and Step 2 with an overall rating. 2. Continue to Final review. 3. Read the heading list. | One H1 for the page and a logical heading order. | Two H1s are visible: portal `H1:Performance Review Submission Portal` and document `H1:Inside Sales Rep End of Month & Performance Action Plan`. Levels jump `H3 Final review document` → `H1` → `H2 Performance scorecard`. | probe tag `P3_CLEAN_A11Y` (`visibleHeadings`) |
| AY-03 | A11y | Low | Field names differ from visible headers | 1. Open Step 2. 2. Compare table column headers with the accessible names of their inputs. | Screen-reader names match the visible words `Last Month` / `This Month`. | Inputs are named `Previous value for Outbound Calls` and `Current value for Outbound Calls` while the columns read `Last Month` and `This Month`. Same for rating selects: both selects on a row share the name `Current rating for Outbound Calls`; the previous-rating select does not say "Last month". | audit tag `A11Y_PANEL3` controls list; `PANEL2 CONTROLS` |
| AY-04 | A11y | Low | Reduced motion | 1. Load with `prefers-reduced-motion: reduce`. 2. Check transition/animation durations. | Motion is removed or reduced. | 1,315 elements keep a 0.07s transition. The media query only sets `.spinner { animation: none }` and `scroll-behavior: auto`; it does not remove hover/focus transitions. | audit tag `A11Y_REDUCED_MOTION`; `PerformanceReviewPortal.html` line 2124 |

## Coverage

| Check | Tried | Result |
|---|---|---|
| Visible controls have an accessible name (Step 1, Step 2, Step 3) | Yes | Pass — 0 unnamed buttons/links/inputs/selects with our name check |
| Images with `alt` | Yes | Pass — 0 images missing `alt` |
| Iframes with title/label | Yes | Pass — 0 unnamed iframes |
| Landmarks | Yes | Fail — AY-01 |
| Heading order | Yes | Fail on Step 3 — AY-02; Step 1 and Step 2 use H1 → H2 |
| Focus order, Step 1, keyboard only | Yes | Pass — logical order; all 12 tested stops show a 3px focus ring; inputs also show focus shadow |
| Focus on validation error | Yes | Pass — Step 1 moves to first invalid field; missing overall rating moves focus to the select and sets `aria-invalid=true` |
| Live regions | Yes | Pass — 14 `aria-live` regions present |
| Light theme contrast | Yes | Pass — covered by the Playwright test "Light theme keeps key labels at readable contrast" |
| Dark theme key labels | Yes | Pass — visual review of screenshots; labels, headers and pills are clearly readable on the dark card backgrounds |
| 200% zoom reflow (720 × 450 CSS px) | Yes | Pass — 0 horizontal overflow on Step 1 and Step 2; no clipped labels or buttons |
| 320 px reflow | Yes | Pass — 0 horizontal overflow on Step 1, Step 2 and Step 3 |
| Reduced motion | Yes | Partial — AY-04 |
| Real screen reader (NVDA/VoiceOver) announcements | No | Not tested — no screen reader in this environment |
| Color-blind differentiation of EE/ME/BE | Yes | Partial — pills also carry the text code (EE/ME/BE), so color is not the only signal |

## Top 3 fixes for keyboard and screen-reader users

1. Add a `<main>` landmark around `#main-app` (AY-01).
2. Fix Step 3 heading structure: one H1, and use H2 for the document title or make the document preview a labelled region (AY-02).
3. Make the previous/current rating names say "Last month rating" and "This month rating" to match the visible headers (AY-03).

## Production re-run after fixes (2026-12-30)

### Fix status

| ID | Status | Evidence from the production re-run |
|---|---|---|
| AY-01 | **Fixed** | One main landmark: `MAIN`, `role="main"`, accessible name `"Performance review workspace"`; it wraps `#panel-3` and the skip link targets `#main-app` (target exists). Header count 2, nav count 2. |
| AY-02 | **Fixed** | Step 3 visible headings: one H1 (portal), then H2 "Final review" → H3 "Final review document" → H2 "Inside Sales Rep End of Month & Performance Action Plan" → H2 "Performance scorecard" → H2 "Coaching, commitments and sign-off" → H3 cards/report titles → H3 "Complete the review". Document title tag is H2; skipped levels: none. |
| AY-03 | **Open** | Headers: `KPI / Measure`, `Last Month`, `Last Month's Rating`, `This Month`, `This Month's Rating`, `Remove`. Row indexes: `Previous value for …`, `Current value for …`, and both selects share `Current rating for …`. |
| AY-04 | **Open** | With `prefers-reduced-motion: reduce`, animations stop (0 visible animations over 5 ms) but 36 visible body elements (skip link, header, toast, etc.) keep the 0.07 s transition; 1,307 body elements have a transition over 5 ms when hidden elements are counted. Reduced-motion CSS rules are present and use `!important`, but more specific 0.07 s rules still win on those 36 elements. |

Inline validation is now accessible: the error has `role="alert"`, sits directly after the edited input in the same cell, is linked by `aria-describedby="kpi-value-error-v528"`, and the field gets `aria-invalid="true"`. On a valid value the error is removed and `aria-invalid="false"`.

### Remaining findings (open)

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| AY-03 | A11y | Low | Field names differ from visible headers | 1. Open Step 2. 2. Compare table column headers with the accessible names of their inputs and selects. | Screen-reader names match the visible words Last Month / This Month and the rating column. | Inputs are named `Previous value for …` and `Current value for …`; both rating selects on a row share `Current rating for …`. | probe `fieldNames` on production |
| AY-04 | A11y | Low | Reduced motion | 1. Load with `prefers-reduced-motion: reduce`. 2. Check transitions and animations on visible elements. | Motion is removed or reduced. | 36 visible body elements (skip link, header, toast) keep the 0.07 s transition; animations stop. | probe `reducedMotion` on production |

### Re-run coverage

| Check | Tried | Result |
|---|---|---|
| Landmarks and skip link | Yes | Pass — AY-01 fixed; one named main landmark that contains Step 3 |
| Heading outline on Step 3 | Yes | Pass — AY-02 fixed; one H1, H2 document title, no skipped level |
| Inline KPI error semantics | Yes | Pass — `role="alert"`, `aria-describedby`, `aria-invalid`, same-cell placement, clears on valid value |
| Visible control names on Step 2 | Yes | Pass — 0 unnamed visible controls |
| 200% zoom reflow (720 × 450 CSS px) | Yes | Pass — 0 horizontal overflow on Step 2 and Step 3 |
| Saved reviews dialog Escape and focus return | Yes | Pass — closes, focus returns to `btn-nav-drafts-v525` |
| Reduced motion | Yes | Partial — AY-04 remains open (36 visible transitions over 5 ms) |
| Real screen reader (NVDA/VoiceOver) | No | Not tested — no screen reader in this environment |

Evidence screenshot: `_screenshots/portal-horde-2026-12-30/recheck-a11y-step3-headings.png`. The production Playwright run also passed the main landmark, Step 3 heading order, validation, contrast and light-theme tests (16 passed, 1.4m).

### Top 3 fixes for keyboard and screen-reader users after re-run

1. Match the KPI field names to the visible headers: "Last month value/rating", "This month value/rating" (AY-03).
2. Remove the remaining 0.07 s transitions under reduced motion so skip link, header and toast motion stop too (AY-04).
3. Explain internal words such as "Flow" in the header status or add a Help control (NB-01).
