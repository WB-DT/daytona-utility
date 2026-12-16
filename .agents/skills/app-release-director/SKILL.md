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
- Done rule: zero open findings that can be verified locally — no Blocker, High, Medium, Low, partial, or "accepted limit" row left open. Fix and retest every such finding. Only an item that needs a live test (real tenant, live service, real file, real device, or real network) may stay open; mark its status "Needs live test", note what to test, and do not count it as open. Zero Critical or High security findings. Performance is inside budget. The zip is checked.

## Setup
1. Read the build tag, the origin, the auth config and the test data (`mock-data.json`).
2. Write the plan in `DIRECTOR-LOG.md`: rounds, gates and who does each job.
3. Ask once if the test needs data writes or mail sends. Until the user says yes, stay read-only.

## Loop
Run at most 3 rounds unless the user sets another number.
1. Safety and speed: run `app-security-pass` and `app-perf-pass` once per build. Keep both reports.
2. Test: run `app-horde-lead`. Keep its `TEST-REPORT.md`.
3. Merge: remove duplicates, rank by severity, and add your own findings.
4. Gate: open findings that can be checked locally block the gate, even when they are Low or were marked accepted. Go to Package only when none remain.
5. Plan: run `app-fix-order` to write `FIX-ORDER.md`.
6. Fix: make the smallest change that meets each acceptance check. Do not refactor.
7. Retest: run the failing steps, then `app-regression-pass` for the fixed flows and a smoke pass.
8. Log the round: open, fixed, reopened, new, and live-test notes. If a round adds as many findings as it fixes, stop and ask.

## Round-table rule
Run this automatically. Do not wait for the user to ask.
1. Read every open row in the round-table seat reports.
2. For each open row, run its probe or steps. If the finding can be checked locally, fix it, rerun the probe, update the report row to Fixed with the new evidence, and add a feed or live-log note. For an interface fix, capture the before screenshot before the edit and the after screenshot after the retest, then attach both to the note.
3. If a finding needs a live test and cannot be checked in the local harness, set its report status to "Needs live test", note what must be tested, and leave it out of the open count. The round table shows it as a note, not an open item.
4. For every update that changes the interface, capture the "before" screenshot before you edit the interface. Retest, then capture the "after" screenshot at the same viewport. Save both files under `test-results/<app>/roundtable/screenshots/`. Screenshot rules live in one shared definition: `tools/roundtable-media.mjs`, used by the round-table server (`/api/media`, `/api/updates`, and feed loading), `tools/roundtable-log.mjs`, and this skill. Run `node tools/roundtable-media.mjs --rules` for the current path, format, and size rules, and `--check <app> <screenshots/file>` to validate a file (or let `tools/roundtable-log.mjs --before ... --after ...` validate it). Attach them to the conversation note (in `roundtable/feed.json`, `roundtable/live-log.jsonl`, or with `tools/roundtable-log.mjs --before <path> --after <path>`) with:
   `"screenshots": { "before": { "src": "screenshots/<name>-before.png", "alt": "Before: ..." }, "after": { "src": "screenshots/<name>-after.png", "alt": "After: ..." } }`
   Use fake data only. Clicking the note in Table talk replaces the panel with a storyboard that shows the full-width stacked Before and After frames; click a frame to open it full size. A failed image shows an error and retries with a fresh request when the storyboard reopens.
5. Refresh the build hashes and evidence. Confirm the round table shows zero open items and every interface update has its storyboard screenshots before you hand off to Package.

## Rules
- Never mark a finding fixed without a passing retest.
- Never hide a failure to make the gate pass.
- Never leave a Low finding open as an "accepted limit" when it can be fixed and retested locally.
- Every interface update note includes before and after screenshots for the round-table storyboard: before taken before the edit, after taken after the retest, at the same viewport.
- Keep the build hash and the file list in the log.
- Keep customer data and tokens out of reports.
- A failing test is a finding. Do not retry it away.

## Package gate
Hand off to `app-release-packager`.
That skill must refuse if a Blocker, a High, or a Critical or High security finding is open, or if any finding that can be checked locally is still open.
The package is done only when the zip opens, the file list matches the manifest, the build hash matches the tested page, and the smoke test passes from the unpacked zip.

## Close
Give: rounds run, findings by severity, security and performance results, what was fixed, live-test notes (not counted as open), the zip path and checksum, and the tests you did not run.
