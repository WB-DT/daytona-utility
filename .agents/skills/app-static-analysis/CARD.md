# Card: app-static-analysis

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Sinks and injection paths must be found by tool, not by hand.
- Inputs: App file, Semgrep, optional CodeQL, `security-report.md`.
- Output: `static-analysis.md`, `semgrep.sarif`.
- Proof: Tool, version, file, sha256, and each finding with file and line.
- Limits: Read-only. A dropped result needs a reason.
- Failures that count: a secret in the shipped file, an unescaped value at a sink, an `error` result that survives the hand check, a sink count that disagrees with the security report or names no file.

## Eval

- Case: Count the sinks in the packaged build and compare with `security-report.md`.
- Pass rule: The counts agree for the same file, and no unescaped value is open.
- Result: fail on 2026-12-10: counts now agree (159 `innerHTML`, 2 `insertAdjacentHTML` in the packaged copy; the report said 159 and 3 for `live.html` after the S3 fix). Still open: 2 unescaped values, rep name and load error.
