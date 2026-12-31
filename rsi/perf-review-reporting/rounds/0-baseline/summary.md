# RSI Round 0 — Baseline

- **Target**: `PerformanceReviewReporting.html` (unmodified).
- **Eval set**: frozen held-out `data/heldout.jsonl` (15 cases; judge `judge.mjs`, deterministic Playwright, k=1).
- **Result**: 2/15 passed (accuracy 13.3%); passed H13 (demo guardrail) and H15 (live word-rating guardrail).
- **Guardrail**: `node tools/check-performance-reporting.mjs` baseline 129/129.
- **Judge agreement**: deterministic assertions; spot-checked rationales against the portal schema and baseline DOM — agreement 15/15.
- **Weakness clusters**: 5 (see `weaknesses.md`), 13 failed cases.
- **Train**: none (baseline target only).
- **Decision**: keep baseline as reference; apply targeted edits in round 1.
- **Artifacts**: `eval.jsonl`, `metrics.json`, `failures.jsonl`, `weaknesses.md`.
