# Director log

> **Current status:** Performance Review Reporting and the shared Team Hub passed the local release gate on 2026-12-16. See `test-results/performance-review/FINAL-10-REPORT.md` and `TEST-REPORT-round3.md`. The earlier ACT round stays below as history.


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


## Local closure — Performance Review Reporting — 2026-12-16

- Owner: director skill `app-release-director`
- Target: `release/daytona-utility-main/PerformanceReviewReporting.html` (194,245 bytes, 2,755 lines, LF, SHA-256 `b33138eeb8a059ad0998eba16c7c257533a4ee8868a1753cd8544762dcceb858`)
- Scope: local only; no online publish, push, or commit.
- Role reports: `test-results/performance-review/final-agents/{ui,ux,security,data-engineer,horde,dev}.md`
- Gate: **PASS for local closure** — 28 unique locally checkable findings fixed (UI 5, UX 9, Security 5, Data Engineer 7, Horde 4, Dev 6, with overlap), 0 open across all severities, 0 Critical/High security findings. Only "Needs live test" notes remain.
- Security: 0 Critical, 0 High; the 5 locally checkable security findings are fixed (CSV formula neutralization, exact-origin nextLink guard, sign-out cache clear with warning, friendly errors, pinned MSAL SRI).
- Checks: app 129/129, round table 134/134, app skills 21 with no problems, zip checks 12/12, extracted Portal/Reporting zip smoke 200 with zero errors and matching reporting hash.
- Live-test notes (not counted as open): real tenant MSAL popup/consent/refresh/logout; Dataverse roles, record sharing, team-only enforcement and tenant schema/populated fields; hosting headers and production redirect URI; screen-reader and real touch-device passes.
- Package: `release/packages/PerformanceReviewPortal/` and `release/packages/PerformanceReviewPortal.zip` (12 files, 1,113,356 bytes, SHA-256 `bbc804fd9f2448b70a9c450fd3b1035422ae17a9f2fbcd9cae9ce48cd19bbbd5`); manifest updated.
- Interface update evidence: `test-results/performance-review/roundtable/screenshots/reporting-before.png` and `reporting-after.png` attached to the round-table note; stacked-storyboard pass evidence `storyboard-stacked-before.png` and `storyboard-stacked-after.png` attached to the live log.
- Tests not run: live Microsoft sign-in/Dataverse/Graph/Power Automate calls, screen-reader and physical device tests.
