# Card: app-horde-mobile

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: The app must work on a phone.
- Inputs: App URL, fixture.
- Output: `mobile-report.md`.
- Proof: Each finding gives the viewport size.
- Limits: Read-only. Touch targets and the on-screen keyboard need a by-hand check.
- Failures that count: sideways scroll at 390x844, 844x390 or 320x568.

## Eval

- Case: Run ACT at 390x844, 844x390 and 320x568.
- Pass rule: No sideways scroll at any of the three sizes.
- Result: pass on 2026-12-10: 390/390, 844/844, 320/320.
