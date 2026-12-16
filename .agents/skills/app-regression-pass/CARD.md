# Card: app-regression-pass

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Inputs: `tools/eval_round.mjs`, origin, fixture, `FIX-ORDER.md`.
- Output: `REGRESSION.md`, `tests/`, `visual/baseline/`.
- Proof: Two runs, same numbers, pasted in the report.
- Limits: No app edit. No writes to shared records.
- Failures that count: the two runs disagree on the record count, the card count or any eval result. Note: a suite for another app, such as `tests/list.spec.js`, does not count.

## Eval

- Case: Run the eval round twice and both runs must agree.
- Pass rule: Record count, card count and every eval result are the same on both runs.
- Result: pass on 2026-12-10: both runs gave 41 records, 31 cards and the same 7 results (3 of them fail in both).
