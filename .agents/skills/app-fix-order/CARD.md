# Card: app-fix-order

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Test findings must become fix tasks.
- Inputs: `TEST-REPORT.md`, `security-report.md`, `perf-report.md`.
- Output: `FIX-ORDER.md`.
- Proof: Every task has an acceptance check.
- Limits: No task wider than its finding.
- Failures that count: a finding with no task and no closed reason, a task with no acceptance check, a task that changes more than its finding, a "will not fix" with no reason or no user yes.

## Eval

- Case: Turn one round of findings into tasks, including one withdrawn finding.
- Pass rule: Every finding has one task with a check, or a closed reason with evidence.
- Result: pass on 2026-12-10: F1 to F10 mapped to tasks, each with a check; F8 closed with `test-results/evals/hasnotes.json`.
