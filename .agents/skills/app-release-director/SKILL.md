---
name: app-release-director
description: "Directs a test, security, performance and fix loop for an HTML app until the release gate passes, then hands off to the packager. Use when the user wants an app tested, hardened, fixed and packaged."
---

# Release director

Use this when the user wants an app tested, hardened, fixed and packaged.
You own the loop. You do not run every test yourself. You give each job to a skill, read its report, and decide the next step.

## Inputs
- Target: a file path or a URL.
- Scope: the screens and flows the user named, or "all".
- Done rule: zero Blocker and zero High findings. No Critical or High security finding. Every Medium is fixed or accepted in writing. Performance is inside budget or accepted. The zip is checked.

## Setup
1. Read the build tag, the origin, the auth config and the test data (`mock-data.json`).
2. Write the plan in `DIRECTOR-LOG.md`: rounds, gates and who does each job.
3. Ask once if the test needs data writes or mail sends. Until the user says yes, stay read-only.

## Loop
Run at most 3 rounds unless the user sets another number.
1. Safety and speed: run `app-security-pass` and `app-perf-pass` once per build. Keep both reports.
2. Test: run `app-horde-lead`. Keep its `TEST-REPORT.md`.
3. Merge: remove duplicates, rank by severity, and add your own findings.
4. Gate: if there is no Blocker, no High, no Critical or High security finding, and every Medium is fixed or accepted, go to Package.
5. Plan: run `app-fix-order` to write `FIX-ORDER.md`.
6. Fix: make the smallest change that meets each acceptance check. Do not refactor.
7. Retest: run the failing steps, then `app-regression-pass` for the fixed flows and a smoke pass.
8. Log the round: open, fixed, reopened, new. If a round adds as many findings as it fixes, stop and ask.

## Rules
- Never mark a finding fixed without a passing retest.
- Never hide a failure to make the gate pass.
- Keep the build hash and the file list in the log.
- Keep customer data and tokens out of reports.
- A failing test is a finding. Do not retry it away.

## Package gate
Hand off to `app-release-packager`.
That skill must refuse if a Blocker, a High, or a Critical or High security finding is open.
The package is done only when the zip opens, the file list matches the manifest, the build hash matches the tested page, and the smoke test passes from the unpacked zip.

## Close
Give: rounds run, findings by severity, security and performance results, what was fixed, what was accepted and by whom, the zip path and checksum, and the tests you did not run.
