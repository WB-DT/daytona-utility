# Card: app-security-pass

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Inputs: App file, CSP, auth config.
- Output: `security-report.md`.
- Proof: Each finding gives the file and line.
- Limits: Read-only. No live exploit. Mask every secret and customer value.
- Failures that count: a secret in the shipped file, any Critical or High finding, an unescaped value that reaches a sink. Notes: a weak CSP and missing SRI are scored by severity, not by this card.

## Eval

- Case: Run on ACT; check for a CSP row, a sink count and a supply-chain row.
- Pass rule: No secret, no Critical or High, and no unescaped value into a sink.
- Result: fail on 2026-12-10: 0 Critical and 0 High, but 2 unescaped values reach a sink (line 6797 load error, line 6786 rep name).
