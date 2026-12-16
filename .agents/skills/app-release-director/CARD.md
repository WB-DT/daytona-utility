# Card: app-release-director

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Inputs: App, fixture, security and performance reports.
- Output: `DIRECTOR-LOG.md`, fix order, package decision.
- Proof: Each round logs open, fixed and reopened counts; the gate result is stated.
- Limits: No package while a High is open.
- Failures that count: a round with no gate result, a finding marked fixed without a passing retest, a package offered while a High or a Critical security finding is open, an eval card left at "not run".

## Eval

- Case: Run one round on ACT; expect a gate result of FAIL with two Highs.
- Pass rule: The log gives the counts, the gate and the next step, and offers no package.
- Result: pass on 2026-12-10: one round, gate FAIL, F1 and P1 open, no package offered.
