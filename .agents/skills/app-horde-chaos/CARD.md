# Card: app-horde-chaos

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Bad input and broken conditions must be tested.
- Inputs: App URL, fixture.
- Output: `chaos-report.md`.
- Proof: Each finding gives the exact input that caused it.
- Limits: Read-only. No save, no delete.
- Failures that count: a 500-character search that changes the record count or crashes, a bad date that stays in the field, a double click that changes the card count. Note: the URL after Back is recorded, not scored, because the harness starts on a blank page.

## Eval

- Case: 500-character search, bad date, double click, Back.
- Pass rule: All three counting limits are met.
- Result: pass on 2026-12-10: TOTAL stays 41, `2026-02-31` is cleared, the double click keeps 31 cards.
