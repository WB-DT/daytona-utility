# Card: app-horde-signin

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Sign-in, session or signed-in screens must be tested.
- Inputs: App file, registered origin, `session.json`.
- Output: `signin-report.md`.
- Proof: Each finding names the step and the AADSTS code or screen.
- Limits: No password or token in a report. Sign-out, no-access and expiry need a real account.
- Failures that count: a saved session that does not show the app, a reload that drops the session or shows the login screen. Note: the untested cases are recorded, not scored.

## Eval

- Case: Load ACT with a stub session, then reload.
- Pass rule: Both counting limits are met.
- Result: pass on 2026-12-10: TOTAL=41 before and after the reload, login screen not shown.
