# Playwright test guide

This guide covers the Playwright browser tests in `tests/`. The tests use `@playwright/test` 1.65.2 and headless Chromium. They stub Microsoft sign-in and Dataverse calls, so they do not sign in or write live data.

## Latest run

Date: December 18, 2026

Command:

```
npx playwright test tests/act-auth.spec.js tests/act-cadence-visibility.spec.js tests/act-list.spec.js tests/act-masonville.spec.js tests/act-note-save.spec.js tests/act-smoke.spec.js tests/act-toast.spec.js tests/action-tracker-demo.spec.js tests/docx-parse.spec.js tests/manager-console.spec.js tests/performance-review-portal.spec.js tests/reporting-suite.spec.js tests/workforce.spec.js --workers=4 --reporter=line
```

Shelf checks:

```
node tools/check-local-apps.mjs
```

Result (2026-12-18): **36 ACT tests passed** and **44 other browser tests passed** (Action Tracker 1, docx 2, Manager Console 6, Performance Review Portal 14, Reporting Suite 1, Workforce 13, Redacted CRM 6, round table 1). The Local App Shelf checks passed 66 of 66.

Daytona CRM top bar and theme work (`REDACTED.html`, same day):

```
npx playwright test tests/redacted-crm.spec.js --reporter=line
```

Result: **6 passed** (1.3 m; 1.2-1.3 m across runs); `--repeat-each=2` gave **12 passed** (1.3 m). The Local App Shelf checks passed 65 of 65 after the change. The spec covers the theme toggle, dark Resume modal, compact header at 1440/1024/390/320 (idle and with an active quick view), Tools popover labels and keyboard flow, the All filters overlay, a 24-width sweep, axe-core light/dark with the New Intros dialog, Tools popover and All filters overlay open, the zero-match gallery empty state with Clear filters/search (light and dark, `role="status"`), the Follow-ups count before and after load-more (`30 of 36` then `36 of 36 matching · 41 total`), Clear filters closing the open overlay, workspace widths 390/760/768/900/901/1024/1200/1279/1280px (in the stacked range the card grows to fit both panels, the middle column scrolls with the account header pinned at the top and the workspace footer reachable, and the expand toggle works there too), all seven host dark themes with axe, and blocked browser storage in four contexts (`daytona_*` keys throw, every `setItem` throws, every storage access and getter throws, and a locked non-writable `Storage.prototype` where the window storage getters are swapped for memory stores). Screenshots are in `test-results/top-secret/playwright/` (`workspace-390.png`, `workspace-1024.png`, `empty-filter-light.png`, `empty-filter-dark.png` are new) and the round-table before/after pair is in `test-results/top-secret/roundtable/screenshots/`.

Daytona CRM middle-section redesign (`REDACTED.html`, same day):

- Result after the audit fixes: **6 passed** (1.2 m); `--repeat-each=2` gave **12 passed** (1.2 m). Test 5 now selects the first account before the seven dark-theme axe passes, so the full workspace is checked in every host dark theme. It also checks that quick-action labels are not clipped, contact tile targets are at least 24px, footer buttons share one 34px height, all three footer buttons fit at 320px with an account open, the note history toolbar controls share one 32px height with no clipped labels, and the Show inactive label is visible with a target at least 24px high. New round-table screenshots: `middle-before.png`, `middle-after.png`, `middle-dark-after.png`, `middle-390-after.png`. The redacted file is built by `python tools/build_redacted_crm.py` from the fixed baseline `tools/redacted_crm_baseline.html`: it fills only the `crm-redesign` style and script blocks and stops if any text outside them would change. `node tools/check-local-apps.mjs` ran again after the audit footer fix and reported **65/65** (exit code 0): the redacted-CRM shelf checks passed and no checks failed. An earlier run, before the footer fix, reported 55/65: the 10 failures were Performance Review Portal checks unrelated to this app (its files were being edited at the same time). A note-history cleanup pass later the same day (Activity timeline toolbar in three tidy rows, visible Show inactive control with a 28px target, single-column alternate-address cards, calmer 10px timeline cards and matching dark rules) was retested with **6 passed** (1.3 m) and `node tools/check-local-apps.mjs` reported **65/65** (exit code 0). A follow-up audit fix styled the long-note Read full note control and preview fade to the same scale, wrapped the bulk-owner timeline header at narrow column widths, and added `role="region"` to the alternate-address body; retested **6 passed** (1.3 m) and shelf **65/65**.

Daytona CRM timeline long-note and alternate-address sub-states (`REDACTED.html`, 2026-12-18):

- Result: **8 passed** (1.4 m; the six existing tests, a concurrently added competitor-menu test, and the new timeline sub-state test). The new timeline test stubs timeline rows through `window.actAuthorizedFetch` (a >430-char note and a short note) and alternate-address rows through `window.fetchD365AltAddresses` (three rows, including a long unbroken address line). It asserts 11-12px text and 28-32px controls for `.tlnote-expand`, `.tlnote-preview-label`, the note body and the `.is-note-preview` fade inside `#history-column #qb-notes-preview .tlsec-cohesive`, the fade gradient, the `Read full note` / `Show less` toggle (which drops and restores the preview fade), the `.tlhead` wrap when `.tlbulkwrap` is present, single-column card and field-grid widths filling the body content width, and no horizontal overflow in the cards, timeline feed, history column or page. It then switches to the midnight dark theme and repeats the scale and contrast checks for the note controls and label, and checks that the fade uses the dark gradient instead of white. Built artifact sha256: `efef49cf27cf64db8e799dce128998972c4d077b2611c7e4e160e773fbb657f0` (1,483,483 bytes). `node tools/check-local-apps.mjs` passed **66/66**.

The command leaves out `tests/roundtable-live.spec.js` and `tests/act-hide-logistics.spec.js`. On 2026-12-18, `tests/roundtable-live.spec.js` passed 2 of 2 runs (16.7 s) after it was updated to open each new update before it checks the speech bubble:

```
npx playwright test tests/roundtable-live.spec.js --reporter=line --repeat-each=2
```

`tests/performance-review-portal.spec.js` passed 14 of 14 tests on 2026-12-18. `tests/act-hide-logistics.spec.js` has 5 tests (2 main tests and 3 toolbar widths); all 5 passed on 2026-12-18. Progress watcher checks (`node tools/check-watch-team-progress.mjs`) passed 36 of 36 on 2026-12-18.

Earlier run: the Workforce email download test passed 10 of 10 repeated runs:

```
npx playwright test tests/workforce.spec.js -g "Attendance Email Export" --repeat-each=10 --workers=4 --reporter=line
```

## First-time setup

Run these once on a new machine, from the repo root:

```
npm install
npx playwright install chromium
```

Check that the CLI is available:

```
npx playwright --version
```

## Start the local test servers

The specs load apps from local servers. Start only what you need.

| App under test | Server command | Default URL |
| --- | --- | --- |
| ACT and Manager Console | `node release/daytona-utility-main/tests/server.mjs 4431` | `http://127.0.0.1:4431/ACTPrerelease.html` and `http://127.0.0.1:4431/Managers%20Console.html` |
| docx reader | `python -m http.server 4413 --bind 127.0.0.1` | `http://127.0.0.1:4413/docx/index.html` |
| Action Tracker demo and Reporting Suite | `node tools/local_apps_server.mjs` | `http://127.0.0.1:4440/action-tracker/index.html` |
| Performance Review Portal | `node release/daytona-utility-main/tests/server.mjs 4414` | `http://127.0.0.1:4414/index.html` |

Run the docx server from the repo root. Check a server before a full run:

```
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4413/docx/index.html
```

The Workforce, round-table live, and ACT cadence visibility specs start their own servers. The Action Tracker and Reporting Suite specs use the local shelf on port 4440. The Performance Review Portal spec uses the static server on port 4414.

## Run the tests

Run the whole suite:

```
npx playwright test --reporter=line
```

On a busy machine, add `--workers=4`. With more workers, Chromium can crash or a worker process can exit.

Run one spec:

```
npx playwright test tests/workforce.spec.js --reporter=line
```

Run the Local App Shelf checks:

```
node tools/check-local-apps.mjs
```

Run one test by title:

```
npx playwright test tests/workforce.spec.js -g "Attendance Email Export" --reporter=line
```

Repeat a test to catch flaky behavior:

```
npx playwright test tests/workforce.spec.js -g "Attendance Email Export" --repeat-each=10 --workers=4 --reporter=line
```

Override a server URL when a port differs:

```
APP_URL=http://127.0.0.1:4431/ACTPrerelease.html npx playwright test --reporter=line
MANAGER_URL=http://127.0.0.1:4431/Managers%20Console.html npx playwright test --reporter=line
DOCX_URL=http://127.0.0.1:4413/docx/index.html npx playwright test --reporter=line
PR_BASE=http://127.0.0.1:4414 npx playwright test tests/performance-review-portal.spec.js --reporter=line
```

## What each spec covers

| Spec | Tests | Needs server | What it checks |
| --- | --- | --- | --- |
| `tests/act-auth.spec.js` | 1 | 4431 | Newest cached tenant account wins over a stale saved account. |
| `tests/act-cadence-visibility.spec.js` | 4 | Own | Cadence and Retention reps see assigned Cadence records; apostrophe escaping; missing `cr714_accountrep` column fallback. |
| `tests/act-hide-logistics.spec.js` | 5 | 4431 | Hide logistics hides logistics notes, updates counts and empty state, resets counts on empty-history accounts, persists across account switch and reload, syncs Review Workspace Note History, fits 390 px, and stays paired with Compact at 700, 800, and 900 px without overflow. |
| `tests/act-list.spec.js` | 7 | 4431 | 41 fixture records load; Has Notes filter and reset; search; detail view; account links; keyboard open with no Masonville write; escaped search text. |
| `tests/act-masonville.spec.js` | 6 | 4431 | Note save reaches the Masonville queue; Send creates one sales call; Flow-disabled fallback; retry when no direct path; no retry without a readable GUID; MVGO Catalog request creates an ISLead sales call for the Catalog team. |
| `tests/act-note-save.spec.js` | 1 | 4431 | Note saves to the stubbed Dataverse table. |
| `tests/act-smoke.spec.js` | 3 | 4431 | Fixture loads without errors; card opens detail; email asset payload loads. |
| `tests/act-toast.spec.js` | 2 | 4431 | ACT toast uses the Manager card style; manager notifications show Open account and Dismiss. |
| `tests/action-tracker-demo.spec.js` | 1 | 4440 | Guided tour of all 7 Action Tracker demo pages with KPI checks and screenshots. |
| `tests/docx-parse.spec.js` | 2 | 4413 | Sample and generated `.docx` files show paragraphs, tables, comments, and tracked changes. |
| `tests/manager-console.spec.js` | 6 | 4431 | Scoped queue, deep link, note save, 390 px layout, notification toast, error toast and reload, stale cache guards, account switch during slow or finished save. |
| `tests/performance-review-portal.spec.js` | 11 | 4414 | Setup validation, focus and future hire date; review type panels and EOQ wording; rating labels and persistence; KPI validation, aggregation and manual rows; Reset KPI rows restores the original parsed value and keeps a manual KPI row; tools menu; drafts; demo review; 390/320 px mobile; light theme contrast. |
| `tests/redacted-crm.spec.js` | 6 | 4440 | Daytona CRM redacted local copy: theme toggle, keyboard and reload persistence; dark Resume modal; compact top bar at 1440/1024/390/320 idle and with an active quick view, plus a 24-width sweep; Tools popover labels and keyboard flow; All filters overlay and Reset; axe-core WCAG A/AA light and dark with the New Intros dialog, Tools popover and All filters overlay open; zero-match filter/search empty state with Clear filters/search, Follow-ups count before and after load-more, Clear filters closing the open overlay; workspace at 390/760/768/900/901/1024/1200/1279/1280px (stacked panels full height in a growing card, scrolling middle column, pinned account header, reachable footer, expand toggle); all seven host dark themes pass axe; blocked browser storage (daytona keys throw, every setItem throws, every storage access and getter throws, locked non-writable Storage.prototype with memory-store getter swap). |
| `tests/reporting-suite.spec.js` | 1 | 4440 | Reporting suite local app: 8 pages, filters, login view, 5-minute refresh label and clean field names. |
| `tests/roundtable-live.spec.js` | 1 | Own | Six agents report live updates and tracker graphics refresh in an isolated temp copy. |
| `tests/workforce.spec.js` | 13 | Own | Workforce app coverage; see the next section. |

## Workforce coverage

`tests/workforce.spec.js` starts the repository static server with `startServer(0)` from `release/daytona-utility-main/tests/server.mjs`. It uses `tests/helpers/workforce-session.js` to fake the Microsoft session and stub Dataverse and Graph.

| Test | What it checks |
| --- | --- |
| 1 | Active roster hides inactive and termed employees and keeps search focus. |
| 2 | Calendar shows make-ups in month and day views and moves through dates. |
| 3 | Record modal traps focus, labels fields, and returns focus on Escape. |
| 4 | Sync blocks a second pull while a slow sync runs and recovers. |
| 5 | Night Shift Manager coverage comes only from the Time Off log (`cr714_timeoff_2s`). Sync never requests the retired schedule dataset. |
| 6 | Manual Night Shift Manager add, edit, and cancel write only to the Time Off log. |
| 6b | Full refresh keeps Night Shift Manager coverage from the Time Off log. |
| 6c | Failed full refresh restores cached Night Shift Manager coverage. |
| 6d | Cached old schedule rows and synthetic employees are purged; one full Time Off refresh runs and clears its flag after success. |
| 7 | The retired `NightShiftSchedule.html` page has no old dataset code or scripts; its link opens the Workforce Calendar tab. |
| 8 | Attendance Email Export `.eml` has the entered fields and multipart body. It reads the finished file from `download.path()`. |
| 9 | Dashboard, calendar, CSR tracker, and filter menus fit 390 px and 320 px with no page overflow. |
| 10 | Keyboard tabs, calendar card open with Enter, and Add record use the anchor date. |

The fixture keeps retired `scheduleRows` (Jordan Vale) as a trap. The stub answers the old table if asked, so tests can prove that Workforce and `NightShiftSchedule.html` never request it.

## Safety and output

- Tests use fake sessions and local fixture data. They do not need a real password or token.
- Dataverse and Graph calls are stubbed, so tests cannot write real Dataverse or Graph data. Some ACT specs allow read-only CDN hosts through.
- `tests/roundtable-live.spec.js` copies files to a temp folder and starts its own server. It does not change real logs or tracker files.
- `test-results/` holds evidence files such as docx and Action Tracker screenshots. Playwright's own temp output goes to `test-results-pw/` so the evidence folder is not cleared.
- `playwright.config.js` sets `testDir: "./tests"`, `outputDir: "./test-results-pw"`, `timeout: 30000`, headless mode, and the line reporter.

## Fixing failures

- **`net::ERR_EMPTY_RESPONSE` on port 4413:** an old `python -m http.server` process is stale or two servers share the port. Stop the old server, start one fresh server from the repo root, then check with `curl`.
- **`ERR_CONNECTION_REFUSED` on 4431, 4414 or 4440:** start the missing server with the commands above.
- **Empty download read in Workforce test 8:** read the completed file with `await download.path()` and `fs.readFileSync`. Reading the stream too early can return an empty string.
- **Port already in use:** serve the app on a free port and set `APP_URL`, `MANAGER_URL`, `DOCX_URL`, or `PR_BASE` as shown above.
- **Flaky result:** run the single test with `--repeat-each=10` before changing code. Fix the cause, then rerun the spec and the full suite twice.

## Adding or changing tests

1. Put browser specs in `tests/` with the name `*.spec.js`.
2. Use shared setup from `tests/helpers/act-session.js` or `tests/helpers/workforce-session.js` when it fits.
3. Use role or label locators and web-first assertions such as `await expect(locator).toBeVisible()`.
4. Assert that `errors` is empty so page errors and console errors fail the test.
5. Keep fixture data fictional and never add a real password or token.
6. Run the new spec first, then run the full suite twice:
   `npx playwright test --reporter=line`
