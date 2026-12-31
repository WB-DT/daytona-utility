# RSI state — Performance Review Reporting

- **Target**: `PerformanceReviewReporting.html` (root copy; synced to `release/daytona-utility-main/` and `release/packages/PerformanceReviewPortal/`, LF line endings).
- **Task**: Make the reporting app display the results that `PerformanceReviewPortal.html` (origin/main) submits to Dataverse (`cr714_employeeperformancereviews`: overall/attendance ratings, KPI scorecard `cr714_kpi1..8`, extended rating columns, comments), and add EmployeeInformation-based dropdowns to view different teams and departments for testing.
- **Rubric**: A case passes only when the required UI behavior is visible in the DOM with exact labels/codes, untrusted Dataverse text is escaped, and the page has zero page/console errors. Judge is deterministic Playwright (no model sampling); `k = 1`, disagreement threshold not applicable (deterministic).
- **Primary metric**: held-out accuracy = passed held-out cases / 15 frozen cases (`data/heldout.jsonl`).
- **Guardrail metrics**: `node tools/check-performance-reporting.mjs` stays 100% passing (129 original checks preserved; now 139/139 with 10 added checks); existing demo/live scope behavior unchanged (H13, H15); no page errors; no live writes.
- **Threshold**: accept a round only if primary metric improves and guardrail metrics stay at 100%.
- **Budget**: 2 rounds (spent 1).
- **Current accepted version**: round 1 — **15/15 (100.0%)** held-out; generated `data/generated/round-1.jsonl` **6/6**; existing suite **139/139**. Baseline was 2/15 (13.3%).
- **Status**: **closed** — held-out plateau/complete; no remaining failures; no further rounds needed.
- **Judge commands**:
  - `node rsi/perf-review-reporting/judge.mjs --app PerformanceReviewReporting.html --cases rsi/perf-review-reporting/data/heldout.jsonl --out rsi/perf-review-reporting/rounds/1`
  - `node rsi/perf-review-reporting/judge.mjs --app PerformanceReviewReporting.html --cases rsi/perf-review-reporting/data/generated/round-1.jsonl --out rsi/perf-review-reporting/rounds/1-generated`
- **Guardrail command**: `node tools/check-performance-reporting.mjs` → `Performance Review Reporting checks: 139/139 passed`.
- **Artifacts**: `rounds/0-baseline/{summary.md,weaknesses.md,train.md,failures.jsonl,eval.jsonl,metrics.json}`, `rounds/1/{summary.md,weaknesses.md,train.md,failures.jsonl,eval.jsonl,metrics.json}`, `rounds/1-generated/`.
