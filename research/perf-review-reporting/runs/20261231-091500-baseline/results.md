# Run 20261231-091500 — Baseline

- **Phase**: Baseline
- **Strategy**: Unmodified `PerformanceReviewReporting.html` measured against the frozen portal rubric and existing check suite.
- **Evidence set**: 15 frozen held-out cases in `rsi/perf-review-reporting/data/heldout.jsonl`; `tools/check-performance-reporting.mjs`.
- **Environment**: Windows, Node v24.19.0, Playwright 1.65.2 headless Chromium; 2026-12-31.
- **Commands**:
  - `node tools/check-performance-reporting.mjs` → `Performance Review Reporting checks: 129/129 passed`
  - `node rsi/perf-review-reporting/judge.mjs --app PerformanceReviewReporting.html --cases rsi/perf-review-reporting/data/heldout.jsonl --out rsi/perf-review-reporting/rounds/0-baseline` → `2/15 passed (accuracy 13.3%)`
- **Metrics**: held-out accuracy 2/15 (13.3%); passed: H13 demo guardrail, H15 word-rating guardrail; failed: H01–H12, H14.
- **Validity**: existing behavior green; all portal-result and dropdown cases fail (no KPI table, no code mapping, no attendance, no team dropdowns, CSV missing columns).
- **Conclusion**: proceed to Explore/Compare; baseline is credible and stable.
