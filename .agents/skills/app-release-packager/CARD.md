# Card: app-release-packager

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: The app passed the gate and needs a zip.
- Inputs: Reports, app files, tests, baselines.
- Output: `release/<name>.zip` and `MANIFEST.txt`.
- Proof: Entry sizes match the manifest; no secret or real data; smoke passes.
- Limits: Refuse if a High or Critical security finding is open, or if any finding that can be checked locally is still open. Only "Needs live test" notes may stay open, and they are not counted as open.
- Failures that count: a zip built while a High or a Critical security finding is open, a locally checkable finding left open as an "accepted limit", a live-test note counted as open, an entry that does not match the manifest, a blocked file in the zip (`.env`, `session.json`, token, real data), a smoke test that fails from the unpacked zip, an app hash that differs from the tested build, a zip built from an older copy than the tested closure build.

## Eval

- Case: Build a zip from ACT and unpack it; check the manifest and the count.
- Pass rule: The zip opens, the counts match, no blocked file, and the hash matches the tested copy.
- Result: fail on 2026-12-10: 18 files and a matching manifest, but the zip was built while F1 and P1 were open and it holds no security or perf report.
