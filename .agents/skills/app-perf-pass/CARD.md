# Card: app-perf-pass

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Inputs: Served app, fixture, Chromium.
- Output: `perf-report.md`, `perf.json`.
- Proof: Three runs, median, budget per row.
- Limits: No code change. No speed claim without two numbers.
- Failures that count: LCP over 2.5s, INP over 200ms, CLS over 0.1, DOM over 3,000 nodes, page JS over 2MB, one interaction over 200ms.

## Eval

- Case: Run on ACT; check the load, DOM, interaction and heap rows.
- Pass rule: Every budget row is inside its limit.
- Result: fail on 2026-12-10: first paint 6.36s against a 2.5s limit. INP 18ms, DOM 2,051 and 1.93MB are inside budget.
