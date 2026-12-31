# RSI Round 1 — Targeted fixes

- **Target**: `PerformanceReviewReporting.html` (root; synced to both release copies).
- **Eval sets**:
  - Frozen held-out `data/heldout.jsonl` (15 cases) → **15/15 passed (accuracy 100.0%)** — improved from 2/15 (+13 cases).
  - Generated targeted `data/generated/round-1.jsonl` (6 cases) → **6/6 passed** (`rounds/1-generated/`).
- **Guardrails**:
  - Existing suite `node tools/check-performance-reporting.mjs` → **139/139 passed** (129 original + 10 new checks for dropdowns, scorecard, CSV columns, live switching; axe dark/light, 390 px mobile included).
  - H13 (demo guardrail) and H15 (live word-rating guardrail) stay correct.
  - No page errors in demo or live stub; XSS payload escaped; malformed KPI JSON ignored.
- **Weaknesses fixed**: W1–W5 (see `weaknesses.md`).
- **Regressions**: 3 regressions found and fixed before the gate: axe `scrollable-region-focusable` on KPI scroll wrapper (added `role="region"`, `aria-label`, `tabindex="0"`), CSV cell mapping bug that skipped per-cell formula neutralization, and a check-stub omission of the other-team review (test fixture only).
- **Gate decision**: **accept** round 1. Primary metric improved 2/15 → 15/15 and guardrails stay at 100%. Stopped after round 1 (budget 2; no remaining failures).
- **Artifacts**: `eval.jsonl`, `metrics.json`, `failures.jsonl`, `weaknesses.md`, `train.md`; generated results in `rounds/1-generated/`.
