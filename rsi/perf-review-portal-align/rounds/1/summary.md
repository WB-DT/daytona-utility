# RSI Round 1 — Portal contract alignment

- **Target**: `PerformanceReviewReporting.html` (root; synced to both release copies).
- **Eval sets**:
  - Frozen held-out `data/heldout.jsonl` (6 cases) → **6/6 passed (accuracy 100.0%)** — improved from 1/6 (+5 cases).
  - Generated targeted `data/generated/round-1.jsonl` (3 cases) → **3/3 passed** (`rounds/1-generated/`).
- **Guardrails**:
  - Existing suite `node tools/check-performance-reporting.mjs` → **146/146 passed** (139 baseline + 7 new checks for Portal query contract, live period labels, Portal feedback/context, XSS escaping, feedback search and CSV fallback).
  - Portal Playwright suite `tests/performance-review-portal.spec.js` → **29 passed**.
  - Portal files unchanged: `git diff --name-only -- PerformanceReviewPortal.html index.html performance-review-*.js` is empty.
  - No page/console errors; XSS payloads escaped; no live writes.
- **Weaknesses fixed**: W1–W5 (see `weaknesses.md`).
- **Test-harness corrections**: the new judge had three test-only corrections while freezing the held-out set: case-insensitive label matching (CSS uppercases labels in `innerText`), allowing the literal `<script>` payload as well as `<img>`, and resolving the `${REVIEW_BASE_SELECT}` interpolation in the select contract. No app behavior was weakened.
- **Gate decision**: **accept** round 1. Primary metric improved 1/6 → 6/6 and guardrails stay at 100%. Stopped after round 1 (no remaining failures).
- **Artifacts**: `eval.jsonl`, `metrics.json`, `weaknesses.md`, `train.md`, `failures.jsonl`; generated results in `rounds/1-generated/`.
