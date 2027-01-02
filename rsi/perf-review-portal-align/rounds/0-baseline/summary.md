# RSI Baseline — Reporting before Portal alignment

- **Target**: published Reporting app (`PerformanceReviewReporting.html`) against the current Portal contract (HEAD `0664c236`).
- **Eval set**: frozen held-out `data/heldout.jsonl` (6 cases P01–P06).
- **Result**: **1/6 passed (accuracy 16.7%)** — only P06 (empty-comments guardrail) passed.
- **Failures**: P01 period labels shifted (review date vs review period); P02 missing Portal feedback/context and fallback search/CSV; P03 missing annual Action plan and Employee voice; P04 demo period month mismatch; P05 query missing Portal feedback/context fields.
- **Guardrails at baseline**: Reporting checks 139/139; Portal Playwright suite exit 0.
- **Conclusion**: proceed to targeted Reporting-only fix (decision E2).
