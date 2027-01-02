# Performance Review Portal + Reporting — Documentation package

Recorded on 31 December 2026 from `guide/performance-review/guide.json`. This folder contains the full Playwright tour, the matching video, the PPTX deck, screenshots and the formatted completion email artifact.

## Start here

- `PerformanceReview-Tour-guide.pptx` — 40-slide deck: title, 23 steps, 15 sections with zoom crops and field lists, closing slide, speaker notes on every slide.
- `demo.mp4` / `demo.webm` — 1500×950, 25 fps, 219.76 s captioned tour. Captions use the same titles and text as the deck and `tour-script.md`.
- `preview.html` — browser preview of the deck content.
- `tour-script.md` — the script with actions, narration and field lists. `steps.json` and `sections.json` are its source data.
- `completion-email.html` / `completion-email.eml` — formatted email artifact (not sent).
- `verification.txt` — deck, zoom, preview and video checks.

## What the tour covers

1. **Portal (steps 01–15, sections S01–S10)** — sign-in screen, setup, KPI comparison, side-by-side viewer, final review document, Word export, acknowledgment, saved reviews, completed reviews, review archive and 390 px phone layout.
2. **Reporting (steps 16–23, sections S11–S15)** — team review history, shared review-period labels, review detail with Portal feedback and context, search by Portal feedback, CSV Comments fallback, Live leaderboard, Zenith team dashboard and 390 px phone layout.

## Screenshots

- `step-01.png` to `step-23.png` — one clean screenshot per step.
- `section-01.png` to `section-15.png` — full screenshot per reference section.
- `section-01-zoom.png` to `section-15-zoom.png` — tight zoom crop for every section.
- `video-storyboard.png` — sampled frames across the video.

## Checks recorded

- Reporting Playwright checks: **146/146 passed** (`playwright-reporting-checks.log`).
- Portal Playwright suite: **29 passed** (`portal-playwright.log`).
- Reporting RSI held-out cases: **6/6 passed**; generated cases: **3/3 passed**.
- Deck: 40 slides, every step/section slide has a picture, alt text and notes; every section has a zoom crop and fields; mirror copy identical.
- Video: both files 1500×950, 219.76 s; WebM VP9 and MP4 H.264.
- Portal application files were not edited; Reporting was aligned around the Portal.

## Notes

- No live Dataverse writes were made. The Portal and RSI tour use local test stubs; Reporting uses fictional demo data.
- No commit, push, publish or email send was done.
- The Reporting app changes are in `PerformanceReviewReporting.html` and its release copies; see `docs/PERFORMANCE-REVIEW-REPORTING.md`.
