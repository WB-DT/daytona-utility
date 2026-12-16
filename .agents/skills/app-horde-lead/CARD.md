# Card: app-horde-lead

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: A full end-user pass is wanted.
- Inputs: App URL, `mock-data.json`, saved session.
- Output: `TEST-REPORT.md` and a coverage list.
- Proof: Findings have steps and evidence; counts per severity.
- Limits: Read-only. No mail, no shared-record change.
- Failures that count: a record count that is not the fixture count, no cards drawn, fewer controls in the coverage list than the page shows, a finding with no evidence.

## Eval

- Case: Run ACT with the fixture through `tools/eval_round.mjs`; expect 41 records.
- Pass rule: All three counting limits are met.
- Result: pass on 2026-12-10: TOTAL=41, 31 cards, 79 controls in coverage.md.
