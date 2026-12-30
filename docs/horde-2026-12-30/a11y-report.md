# Accessibility report — Performance Review Portal (persona: app-horde-a11y)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Method: Chromium headless accessibility tree checks, keyboard-only focus walk, 200% zoom reflow check (720 × 450 CSS px), reduced-motion emulation. No real screen reader (NVDA/VoiceOver) was used.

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
