# Card: app-horde-power

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: A speed and keyboard check is wanted.
- Inputs: App URL, fixture, saved session.
- Output: `power-user-report.md`.
- Proof: Steps say the keys used and the result.
- Limits: Read-only. No bulk delete.
- Failures that count: `/` does not focus search, a filter that leaves the app's own filtered list unchanged, a clear button hidden while a filter is on. Notes: the Tab path and the drawn card count are recorded, not scored. A drawn card count is not a filter result.

## Eval

- Case: Tab path, `/` shortcut, Has Notes filter, clear button.
- Pass rule: All three counting limits are met.
- Result: pass on 2026-12-10: `/` focuses search; filtered list 41, 4 and 37; clear button shows with a filter on. The 31 drawn cards are F5 and F6, not a filter fault.
