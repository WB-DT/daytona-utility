# Delivery record — Performance Review Reporting aligned to Portal + recorded Documentation tour

Lightweight Software Factory v4 stage record. The repo has no `factory/factory.yaml`, so `factoryctl` was not used. The eight stage outputs are recorded here for traceability.

| Stage | Output | Verdict |
| --- | --- | --- |
| 00 Intake | Request: record a full Playwright tour into `Documentation/` (video matching the scripts, PPTX, screenshots, formatted email) and adjust `PerformanceReviewReporting.html` around the active `PerformanceReviewPortal.html` without changing the Portal. Sources: user chat, agent-command run `20261231-195236-perf-review-docs-integration`, research-lab workspace `research/perf-review-portal-align/`, RSI workspace `rsi/perf-review-portal-align/`. | Pass |
| 01 Triage | Type: reporting alignment + documentation package. Risk: medium (single-file app shared with release copies, read-only Dataverse, active Portal in use). Constraints: Portal HTML/JS/CSS must not change; no live writes or RLS changes; no commit, push, publish, or email send. | Pass |
| 02 Plan | `research/perf-review-portal-align/decision.md` decision E2: update Reporting only. `research/perf-review-portal-align/runs/20261231-195500-spec/plan.md`; alternatives compared in `runs/20261231-200300-compare/results.md`. Tour spec edited in `guide/performance-review/guide.json`. | Pass |
| 03 Build | Reporting: Portal-aligned period labels (`cr714_reviewperiodstart`, fallback review date), Portal feedback selectors/labels with fallbacks and dedupe, Portal context rows, dialog `Portal feedback` block and exact empty comment text, feedback text in card snippet/search/CSV `Comments`. Never selects `cr714_fullreview` / `cr714_finalsummary`. Synced to both release copies. Guide: added `section.afterStep` support in `tools/guide_deck.mjs`; `guide.json` has 23 steps and 15 sections covering Portal then Reporting; fixed stale Portal steps. | Pass |
| 04 Review | RSI loop: held-out baseline 1/6 → round 1 **6/6**; generated round 1 **3/3**; judge covers static query/select/display plus live Playwright scenarios. Research review in `runs/20261231-200700-review/results.md`. Fixed stale Portal tour steps 9–10, offline empty states, closing slide row overflow, and an email table style bug. | Pass |
| 05 Verify | `node tools/check-performance-reporting.mjs` → **146/146 passed**; Portal Playwright suite on `127.0.0.1:4414` → **29 passed**; `git diff --name-only -- PerformanceReviewPortal.html index.html performance-review-*.js` empty (Portal untouched); release copies match root ignoring CRLF. Deck: 40 slides, every step/section slide has a picture, alt text and notes, mirror copy identical. Video: `demo.webm` and `demo.mp4` both 1500×950, 25 fps, 219.76 s, captions from the same `steps.json` / `sections.json` as the deck and script. | Pass |
| 06 Release | Committed as `9197edab` and pushed to `origin/main` on 2027-01-02; GitHub Pages now serves `PerformanceReviewReporting.html` at 219,988 bytes, sha256 `d8658d84af69e53134fc9220e9711bfb276c815011057b584cc7997ababac999`, identical to the committed blob and raw GitHub, with the `Portal feedback` marker present. `Documentation/` holds the full package (2 PPTX, 2 video formats, 23 step PNGs, 15 section PNGs + 15 zoom PNGs, storyboard, `preview.html`, `tour-script.md`, `steps.json`, `sections.json`, `verification.txt`, README, logs, formatted email HTML/EML artifact). Email was not sent. | Released |
| 07 Retro | Reusable findings: align period labels to the review-period field, not the review date; keep ordered select fallbacks and omit large free-text columns; support capturing section screenshots after a specific step when one tour spans two apps; keep the deck closing rows within 5 to avoid slide-bounds errors; verify HTML email table style quotes before generating EML. No `factory/` changes proposed. | Recorded |

## Files touched

- `PerformanceReviewReporting.html`
- `release/daytona-utility-main/PerformanceReviewReporting.html`
- `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html`
- `tools/check-performance-reporting.mjs`
- `tools/guide_deck.mjs`
- `guide/performance-review/guide.json`
- `Documentation/**` (new)
- `docs/PERFORMANCE-REVIEW-REPORTING.md`, `docs/delivery/2026-12-31-perf-review-portal-align-docs.md`
- `research/perf-review-portal-align/**`, `rsi/perf-review-portal-align/**`

## Human approvals

The user asked to commit the task files and push to `main` so GitHub Pages serves the updated Reporting app on 2027-01-02. No email send was requested or done. No live tenant writes or RLS changes were made. The Portal files at HEAD `0664c236` were not edited.
