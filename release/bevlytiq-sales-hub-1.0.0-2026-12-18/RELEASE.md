# Release — BevLytiq Sales Hub 1.0.0-2026-12-18

## Build identity
- App: `BevLytiq_Sales_Hub.html` (single file), build tag `1.0.0-dataverse-2026-12-18`
- Bytes: 196,885
- sha256: `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3`
- Round-4 rebuild (2026-12-27): the user approved T5-T7; pill text "Demo data" on desktop and phone, visible phone status label, 44 px phone touch targets; app HTML only, engine block unchanged (54,358 bytes); review pass 2026-12-28: modal textarea rule fixed, duplicate CSS/checks cut, tests extended, zip spec updated (app HTML + tests; engine block unchanged); flag-fix pass 2026-12-28: the review-pass flags fixed (Settings role buttons and Guided switch, New opportunity and Mark as lost checkboxes 44 px on phones; app HTML + tests; engine block unchanged)
- Publish pass (2026-12-28): `DV_REDIRECT` changed from `https://WB-DT.github.io/daytona-utility/` to the full app URL `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` (`src/01-dataverse.js`); `connOnRegisteredOrigin()` now compares URL origin and pathname (`src/03-sync.js`), which fixes a host-case mismatch that would show the local-origin warning on the published page; app rebuilt; one test updated (static URL) and one added (published origin shows no warning); published at repo root `BevLytiq_Sales_Hub.html` on `main`
- Engine block: 54,419 bytes (`bevlytiq-sales-hub/src/01-dataverse.js`, `02-normalize.js`, `03-sync.js`); `build_app.py` reproduces the same hash
- Registered redirect URI (full app URL; add as a Single-page application redirect URI in the Azure app registration for client `afe649b6-9c70-4b1a-8592-78588284c8ee`): `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` (local tests use 127.0.0.1; sign-in cannot finish there and the app says so)
- Auth: tenant `9a7c474b-f702-4ae4-a2f9-b72a1e117401`, client `afe649b6-9c70-4b1a-8592-78588284c8ee`, scope `https://org23279050.crm.dynamics.com/user_impersonation`, MSAL 2.14.2 with SRI
- Payload assets: none (self-contained file; no `act-payload:` images)

## Release gate
| Gate | Result |
|---|---|
| Blocker / High findings open | 0 |
| Medium findings open | 0 (T1-T3 fixed) |
| Low findings open that can be checked locally | 0 for T1-T7 (T4 in round 3, T5-T7 in round 4 after the user's yes on 2026-12-27; T8-T14 are later suggestions). Review-pass flags fixed in the flag-fix pass 2026-12-28: Settings sheet role buttons (45 x 44 / 77 x 44), Guided switch (266 x 44), New opportunity checkbox `#mx-q` and Mark as lost checkbox `#mx-lw` (44 x 44 hit area; 18 x 18 px box) |
| Critical / High security findings | 0 (S1-S5 accepted: single-file CSP `'unsafe-inline'`, MSAL cache, local live cache cleared on sign-out, server-enforced permissions, user export) |
| Performance budgets | Pass (demo and live-stub, round-4 re-measure: LCP 116-156 ms, DOM 285/246 after load, long task max 90 ms, heap 10 MB, in-page interactions up to 31 ms; CLS not measured; see `perf-report.md`) |
| Playwright suite | Publish-pass build (2026-12-28, `f6c21651…`): 30 passed twice (16.3 s, 16.6 s) + unpacked-zip run 30 passed (19.5 s); red run of the new published-origin test on the old build: 1 failed. Round-4 build + review pass + flag-fix pass: flag-fix build 29 passed twice (13.1 s, 13.7 s) + one run with the app file and spec unpacked from the zip: 29 passed (13.4 s); red run on the review-pass build (touch-target test): 1 failed; review-pass build: 29 passed twice (16.7 s, 15.8 s) + unpacked run 29 passed (16.3 s); the first round-4 zip shipped the old 27-test spec, which failed 3 tests against the round-4 app (24 passed, 47.7 s); red run on the round-3 build: 4 failed; round-3 build: 27 passed twice (16.0 s, 12.0 s) + auditor re-run 27 passed (15.7 s) |
| axe-core | Round-4 build: 0 WCAG A/AA violations in 12 probe states; best-practice `region` notes the `#desk`/`#mob` wrappers only (not WCAG A/AA); mobile deal and desktop main screens pass suite checks (`a11y-report.md`) |
| Look parity | Rounds 1-3: demo look matched the supplied HTML (0 differing pixels; 7 screen pairs byte-identical before/after round 3). Round 4 (user approved T5-T7): the demo look changes on purpose — pill text "Demo data", visible phone pill text, 44 px phone targets; 4 round-4 before/after storyboard pairs. Review pass 2026-12-28: small phone CSS differences (Add 68 x 44, 12 px gap on rows without a leading task/bell control); round-table screenshots are from 2026-12-27. Flag-fix pass 2026-12-28: phone-only changes inside dialogs (Settings role buttons 34 -> 44 px high, Guided switch row 20 -> 44 px, checkboxes 18 -> 44 px hit area with the same 18 px box); desktop above 600 px unchanged |
| Round table | `test-results/bevlytiq-sales-hub/roundtable/`: `app.json`, `live-log.jsonl` (29 lines: 3 system, 13 file, 13 update; 9 updates with before/after pairs, 18 PNG files), zero open seat items |
| Live tenant | Not testable here; notes L1-L5 marked "Needs live test" (not counted as open) |

## Package contents (`MANIFEST.txt` has path, bytes and sha256 for each file)
- `BevLytiq_Sales_Hub.html` — the app (tested build)
- `README.md`, `RELEASE.md`, `DIRECTOR-LOG.md`, `TEST-REPORT.md`, `FIX-ORDER.md`, `PLAN.md`
- `fresh-eyes-report.md`, `power-user-report.md`, `chaos-report.md`, `a11y-report.md`, `signin-report.md`, `mobile-report.md`
- `security-report.md`, `static-analysis.md`, `threat-model.md`, `perf-report.md`, `REGRESSION.md`
- `tests/bevlytiq-sales-hub.spec.js` (current 30-test spec, 43,566 bytes, sha256 `a8e308e7…`; the earlier round-4 zip held the old 27-test file — replaced in the 2026-12-28 review pass; the publish pass added the published-origin test), `tests/helpers/bevlytiq-session.js`
- `fixtures/mock-data.json`, `fixtures/mock-data-logmode.json` (all fake)
- The test helper and specs keep their repo paths (`tests/...`, `release/daytona-utility-main/...`) for running inside the workspace; smoke testing uses the app file at the package root.

## Left out (and why)
- `node_modules/` — dependencies, not shipped; install Playwright + axe-core to run tests.
- `test-results/`, `test-results-pw/` — test output and round-table evidence (screenshots, live log); evidence stays in the workspace at `test-results/bevlytiq-sales-hub/roundtable/` and is not a shipped asset.
- `guide/bevlytiq/` — demo video (`demo.webm`, 19.6 MB, 19,577,366 bytes), guide deck (`bevlytiq-guide.pptx`, 5.8 MB, 25 slides); both regenerated on 2026-12-27 from the round-4 build, `preview.html`, step/section images and JSON. Kept in the workspace (`guide/bevlytiq/`) because the packager list does not include the video/deck and it would add about 30 MB. Not regenerated in the 2026-12-28 review pass or flag-fix pass (no text change; guide images show Add 76 x 44 and the phone dialogs before the flag-fix).
- No `.env`, tokens, `session.json`, customer data, OS junk or `.git` exist in the package; the zip contains no `node_modules`, `test-results`, `.env`, `session.json` or real data.
- Source engine (`bevlytiq-sales-hub/src/`, `tools/`) stays in the workspace; the app file in the package is the built output.

## How to run the package
```bash
python -m http.server 4455 --bind 127.0.0.1 --directory <unpacked package folder>
# open http://127.0.0.1:4455/BevLytiq_Sales_Hub.html
```
Demo mode works on any static origin. Microsoft sign-in and Dataverse reads/writes need the published Pages origin and the real tenant (L1-L5).

## Smoke test from the unpacked zip
Steps: unpack the zip to a temp folder, serve it on 127.0.0.1, open the app in headless Chromium, then:
1. Load: demo page renders Today ("Good afternoon, Jordan"); no page errors.
2. Sign-in path: click the "Demo data" pill -> Data connection dialog shows the three table names and the "Sign in to Dataverse" button; Escape closes it.
3. Main list: Pipeline -> List view -> search "Hospitals" -> 1 row (NYC Health + Hospitals, OPP-26-1002, Approval).
4. Detail view: open that row -> deal header "NYC Health + Hospitals", stage Approval, Deal summary "$1,967.00 /mo est." and "Total contract value $47,607.95".
5. Save: New opportunity -> "Smoke Test Co" -> Create -> deal opens; localStorage holds the new deal.
6. Compare the unpacked app sha256 with the tested hash above.

**Result: PASS (round 4; review pass 2026-12-28; flag-fix pass 2026-12-28; publish pass 2026-12-28)** — all 8 checks passed on the package folder before packing and again from the unpacked final zip (headless Chromium, fresh context):
1. PASS load: Today renders ("Good afternoon, Jordan", key numbers present).
2. PASS sign-in path: the "Demo data" pill opens Data connection, which names the three tables and has the "Sign in to Dataverse" button.
3. PASS dialog closes with Escape.
4. PASS main list: Pipeline -> List -> search "Hospitals" shows 1 row: NYC Health + Hospitals, OPP-26-1002, Approval.
5. PASS detail view: header NYC Health + Hospitals, stage Approval, rail shows $1,967.00 /mo est. and $47,607.95 total contract value.
6. PASS save: New opportunity -> "Smoke Test Co" -> Enter opens the deal and localStorage holds the new deal.
7. PASS no page errors.
8. PASS build hash matches the tested build `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3` (196,885 bytes).

See also: `release/bevlytiq-sales-hub-1.0.0-2026-12-18.zip.sha256` (zip checksum; a zip cannot contain its own hash) and `DIRECTOR-LOG.md` (Package build section: file list, entry count and smoke result).
