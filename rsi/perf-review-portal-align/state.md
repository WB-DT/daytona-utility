# RSI state — Performance Review Portal alignment

- **Target**: `PerformanceReviewReporting.html` (root copy; synced to `release/daytona-utility-main/PerformanceReviewReporting.html` and `release/packages/PerformanceReviewPortal/PerformanceReviewReporting.html`, LF line endings).
- **Task**: Align Reporting with the current Portal Dataverse contract (HEAD `0664c236`): review-period month labels, Portal feedback and context fields, escaped search/CSV fallback, without changing Portal files.
- **Rubric**: A case passes only when the required UI labels, values, period banners, search/CSV behavior and query contract are visible in the DOM with exact labels/values, untrusted text is escaped, and the page has zero page/console errors. Judge is deterministic Playwright (no model sampling); `k = 1`, disagreement threshold not applicable.
- **Primary metric**: held-out accuracy = passed held-out cases / 6 frozen cases (`data/heldout.jsonl`).
- **Guardrail metrics**: `node tools/check-performance-reporting.mjs` stays 100% passing (was 139/139 baseline; now 146/146 with 7 added checks); Portal Playwright suite stays at 29 passed; Portal files have no diff; no live writes.
- **Threshold**: accept a round only if primary metric improves and guardrail metrics stay at 100%.
- **Budget**: 2 rounds (spent 1).
- **Current accepted version**: round 1 — **6/6 (100.0%)** held-out; generated `data/generated/round-1.jsonl` **3/3**; existing suite **146/146**. Baseline was 1/6 (16.7%).
- **Status**: **closed** — held-out complete; no remaining failures; no further rounds needed.
- **Judge commands**:
  - `node rsi/perf-review-portal-align/judge.mjs --app PerformanceReviewReporting.html --cases rsi/perf-review-portal-align/data/heldout.jsonl --out rsi/perf-review-portal-align/rounds/1`
  - `node rsi/perf-review-portal-align/judge.mjs --app PerformanceReviewReporting.html --cases rsi/perf-review-portal-align/data/generated/round-1.jsonl --out rsi/perf-review-portal-align/rounds/1-generated`
- **Guardrail command**: `node tools/check-performance-reporting.mjs` → `Performance Review Reporting checks: 146/146 passed`.
- **Artifacts**: `rounds/0-baseline/{eval.jsonl,metrics.json,summary.md}`, `rounds/1/{summary.md,weaknesses.md,train.md,eval.jsonl,metrics.json,failures.jsonl}`, `rounds/1-generated/`, `data/generated/round-1.jsonl`.
