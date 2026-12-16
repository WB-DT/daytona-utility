# Card: app-horde-newbie

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: A first-time-user check is wanted.
- Inputs: App URL, fixture, no training notes.
- Output: `fresh-eyes-report.md`.
- Proof: Each finding names the control and the exact wording.
- Limits: Read-only.
- Failures that count: a visible control with no name, the first card that does not open a detail, a no-match search with no message.

## Eval

- Case: Read the first screen: control names, first card, no-match search.
- Pass rule: All three counting limits are met.
- Result: fail on 2026-12-10: 9 visible controls with no name (`#theme-toggle-btn`, `#cache-clear-btn`, `#diagnostics-export-btn`, 3 plain buttons).
