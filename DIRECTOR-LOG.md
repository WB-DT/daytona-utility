# Director log — ACT

> **Current status:** see `TEST-REPORT-round2.md`. The next round listed below has now run.


## Round 1 — 2026-12-10

- Owner: director skill `app-release-director`
- Target: live `ACTPrerelease.html`, build `6.10.26-act44-cache-hardening-1`
- Session: fake MSAL account; Dataverse served from `mock-data.json`
- Test harness: `tools/director_round.mjs` (read-only)

### Steps
1. Loaded the app with 41 fixture records.
2. Ran list, search, empty state, note filters, reset, detail, timeline, keyboard, mobile and zoom checks.
3. Collected console errors and blocked hosts.
4. Wrote `TEST-REPORT.md` and `FIX-ORDER.md`.
5. Built the test package with `tools/build_release.py`.

### Results
- 14 of 17 checks pass.
- Open: F1 High, F2 Medium, F3 Medium, F4 Low, F5 Low, F6 Medium.
- Gate: **FAIL** — F1 is High.
- No app code was changed. No real service was called.

### Fixture change during the round
- Notes now use the app's `Modified On:` / `Modified By:` block format.
- Reason: the app drops plain note text. The note filters found 1 row before; 35 rows now carry notes, and the No Notes filter finds 4.

### Security and performance pass — 2026-12-10
- Ran `app-security-pass`: 5 findings (3 Medium, 2 Low), no Critical, no High. Report: `security-report.md`.
- Ran `app-perf-pass`: 3 findings (1 High, 1 Medium, 1 Low). Report: `perf-report.md`.
- The two passes took the gate from one High to two High: F1 (disabled sales flow) and P1 (6.36 s first paint).
- Gate: **FAIL**.
- The package built earlier was not rebuilt, so the zip lacks both reports.

### Package smoke — 2026-12-10
- Unpacked `release/ACT-6.10.26-act44-test-package-2026-12-10.zip` to a temp folder.
- Served it at `http://127.0.0.1:4199/ACTPrerelease.html` (HTTP 200).
- The app file in the zip is byte-identical to the tested file (MD5 `839e7681…8b75f`).
- Ran the same harness with the fixture: **41 records load**, 17 of 19 checks pass.
- Open in the package run: F4 (`true` in the header) and F5 (count 30 vs 31).
- The package can be loaded and used for testing. It is still not releasable, because F1 is High and open.
- Evidence: `test-results/package-smoke-load/round.json` and `run.log`.

### Next round (not run)
1. Fix or accept F1, F2, F3 and F6.
2. Re-run the failing steps and the smoke set.
3. Rebuild the package and check the gate again.
