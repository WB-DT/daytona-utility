---
name: app-release-packager
description: "Builds and checks the final zip: manifest, checksum, no secrets, security and performance reports, smoke test from the unpacked zip. Use only after the release gate passes."
---

# Release packager

Use when the director says the app passed the gate.
Build one zip, check it, and report the path.

## Before you zip
1. Read `TEST-REPORT.md`, `security-report.md`, `perf-report.md`, `REGRESSION.md` and `DIRECTOR-LOG.md`. Refuse if a Blocker or High is open, or a Critical or High security finding is open.
2. Confirm the tested build: file hash, build tag and origin.
3. List what goes in: app files, assets, `README.md`, `TEST-REPORT.md`, `security-report.md`, `perf-report.md`, `REGRESSION.md`, `RELEASE.md`, tests and visual baselines, and `mock-data.json` only if it holds fake data.
4. List what stays out: `node_modules`, `test-results`, `.env`, tokens, `session.json`, real customer data, OS junk.

## Build
1. Make `release/<app>-<version>-<date>/`.
2. Copy only the files on the list.
3. Write `MANIFEST.txt`: path, bytes and sha256 for each file.
4. Zip to `release/<app>-<version>-<date>.zip`.
5. Check the zip: open it, count the entries, compare with the manifest, confirm no blocked file, and compute the zip checksum.

## Final smoke from the zip
1. Unpack to a temp folder.
2. Serve at 127.0.0.1 and open the app.
3. Run the smoke steps: load, sign-in screen, main list, one detail view, one save (read-only if there is no test data).
4. Compare the result with the tested build.

## Report
Give: zip path, bytes, checksum, file count, security and performance result, tests run, tests not run, and each file left out with the reason.
Do not call the package finished if any step failed.
