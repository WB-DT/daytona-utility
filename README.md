# ACT Prerelease, Manager Console, and the docx reader

This repo holds the ACT prerelease app, the ACT Manager Console, the email asset payload, the guides and evidence, and a small browser reader for Word `.docx` files.

## ACT + Manager Console pair

The canonical source is the live repository copy in `release/daytona-utility-main/`.

- **ACT prerelease:** `release/daytona-utility-main/ACTPrerelease.html` (build `6.10.26-act44-hide-logistics-1`). It keeps the single-file app shape. The email asset loader is inline and reads `ACT101_Email_Assets.payload.txt` beside the page. Toasts use the same dark slide-in card as the Manager Console, with a title, body, and optional action buttons; unread manager notifications in ACT show **Open account** and **Dismiss**. Cadence records load when the signed-in rep matches either Cadence Rep (`cr714_accountrep`) or Retention Rep (`cr714_retentionrep`), so a Cadence rep sees the record even when other datasets list a different rep; the query drops a missing column if an older schema does not have it. The **Hide logistics** checkbox in the History toolbar hides logistics notes from the timeline, updates the visible count, persists in the browser, and applies to Review Workspace Note History too.
- **Manager Console:** `release/daytona-utility-main/Managers Console.html`. It uses the CSS and JS files in `assets/` and the supporting files in `modules/`. Unread items raise a toast with Open account and Dismiss; the bell opens the drawer. Failed activity loads show an error toast and are not cached; saving a note invalidates that account's cached history. A save that finishes after an account switch leaves the new account's panel and message draft intact. The response form has response type, message, and Save to ACT.
- **Performance Review Reporting:** `release/daytona-utility-main/PerformanceReviewReporting.html` is the manager reporting workspace. It combines Performance Review Portal team review history, the Manager Console team scope rules, LiveLeaderboard today activity, and Zenith team milestones in three tabs (Team review history, Live leaderboard, Zenith team dashboard). Demo mode uses 143 fictional employees; live mode signs in with the shared MSAL client and reads the shared Dataverse tables. The review timeline pages 10 cards at a time, CSV export neutralizes formula cells, live ratings keep categorical labels, and live errors use friendly text. It displays the Performance Review Portal's submitted results (overall and attendance ratings, the KPI scorecard, extended annual ratings, and reviewer comments), has EmployeeInformation team owner and department dropdowns for testing, and appends attendance/KPI columns to CSV exports. Check it with `node tools/check-performance-reporting.mjs` (139/139 pass, including stubbed live data, axe dark and light, and 390 px mobile). Shared project tracking across chats lives in `test-results/team-hub/PROJECT-TRACKING.md` and the round table's **One team across every chat** section.
- **Manager integration:** `release/daytona-utility-main/act-integration/` holds the notification bridge that is inlined in `ACTPrerelease.html`. `schema/` holds the notification table files.
- **Frozen live page:** `ACT.html` stays unchanged until the prerelease is signed off. The console link in `assets/js/config.js` still points at `ACT.html`.
- **Diagnostics reader:** An ACT Diagnostics export holds the last Send to Masonville alert text, status, account ID, and raw response. Run `node tools/read-act-diagnostics.mjs ACT_Diagnostics_<date>.json` to print that short report.
- **Data and fixtures:** `mock-data.json` has 41 fake ACT accounts. `tools/manager-fixture.mjs` has the Manager Console demo fixture. The Performance Review Portal demo review (`demo-review-*`) uses fictional sample data; rebuild it with `python tools/build_demo_review.py` and check it with `python tools/check_demo_review.py`. Tests and guides stub Microsoft sign-in and Dataverse, so no real sign-in or write happens.
- **Historical files:** `build/` holds the 2026-12-11 snapshots and the performance baselines used by older reports. It is not the current app.
- **Reports:** `TEST-REPORT-round3.md` is the current status. `TEST-REPORT-round2.md`, `TEST-REPORT.md`, `FIX-ORDER.md`, `DIRECTOR-LOG.md`, `security-report.md`, `perf-report.md`, and `threat-model.md` describe older rounds and stay as history.
- **Guides:** `guide/` and `guide.json` for ACT; `guide/manager/` and `guide.manager.json` for the Manager Console.

Run the pair from the repo root:

```
node release/daytona-utility-main/tests/server.mjs 4431
```

Open `http://127.0.0.1:4431/ACTPrerelease.html` and `http://127.0.0.1:4431/Managers%20Console.html`. The `tests/server.mjs` helper serves the live repository copy on `127.0.0.1` only.

All apps on one local shelf:

```
node tools/local_apps_server.mjs
```

Open `http://127.0.0.1:4440/` to test every full app from the team: ACT Prerelease, Manager Console, Performance Review Portal, Performance Review Reporting, the docx reader and the round table. Each app lists its live source; the packaged apps also list their frozen release package copy, and ACT and the Manager Console list the earlier snapshot in `build/`. The page shows live file changes, whether the live copy matches its package, Team Hub notes and a reload-on-change preview.

The shelf starts the round-table server automatically when nothing answers on `127.0.0.1:4417`, so one command brings up both. It reuses a round-table server that is already running and starts it again if it exits. The round-table card shows **Watcher running** when it is ready. When the shelf stops, it stops only the round-table server it started.

The shelf binds `127.0.0.1` only and makes no external network calls. Set `PORT` to change the shelf port, `ROUNDTABLE_AUTOSTART=0` to turn off round-table auto-start, or `LOCAL_APPS_ROOT` to read app files from another folder. On the shelf, ACT, Manager Console and the Portal skip Microsoft sign-in and use local test data (`mock-data.json` for ACT and `tools/manager-fixture-data.json` for Manager Console); the Portal opens the demo review. The shelf injects `tools/local_auth_bypass.js` into served app HTML, so the shipped app files stay unchanged and direct or GitHub Pages copies still require sign-in.

Run the shelf check again with:

```
node tools/check-local-apps.mjs
```

The check uses free local ports and a temporary folder. It checks routes, the host guard, local test-data auth bypass injection and real shelf pages (ACT, Manager Console live and snapshot, Portal live and alias, Portal demo editability, value preservation, demo ratings and one-click Page 3 flow, archive PDF state, archive entry preview and comparison preview), live change tracking, preview reload, restart recovery, and round-table auto-start, reuse, restart and stop. It does not change repo files. Last result: 66 of 66 checks pass.

### Checks

Full Playwright guide: `tests/README.md` (setup, local servers, run commands, coverage, latest results, and troubleshooting).

Root browser checks (80 tests: 36 ACT, 6 Manager Console, 2 docx, 13 Workforce, 1 Action Tracker, 1 Reporting Suite, 14 Performance Review Portal, 6 Redacted CRM, 1 round table):

```
node release/daytona-utility-main/tests/server.mjs 4431
python -m http.server 4413 --bind 127.0.0.1
node tools/local_apps_server.mjs
node release/daytona-utility-main/tests/server.mjs 4414
npx playwright test --reporter=line
```

The ACT and Manager specs use `APP_URL` and `MANAGER_URL` (default `http://127.0.0.1:4431/...`). The docx spec uses `DOCX_URL` (default `http://127.0.0.1:4413/docx/index.html`). The Action Tracker spec uses `http://127.0.0.1:4440/action-tracker/index.html` and the Reporting Suite spec uses `http://127.0.0.1:4440/reporting-suite/index.html` from the local shelf. The Performance Review Portal spec uses `PR_BASE` (default `http://127.0.0.1:4414/index.html`). The Workforce, ACT cadence visibility, and round-table live specs start their own servers.

Live-lane checks:

```
python release/daytona-utility-main/tests/static_checks.py
node release/daytona-utility-main/tests/staged-logic.mjs
node release/daytona-utility-main/tests/console-smoke.mjs
```

Round-table probes (44 checks across six seats):

```
node test-results/act-managers/final-agents/probes/run-probes.mjs
```

## Guides and videos

- **ACT:** `guide/ACT-detailed-guide.pptx` (29 slides, 10 steps, 17 sections), `guide/demo.webm`, `guide/demo.mp4`, and `guide/preview.html`.
- **Manager Console:** `guide/manager/manager-detailed-guide.pptx` (23 slides, 11 steps, 10 sections), `guide/manager/demo.webm`, `guide/manager/demo.mp4`, and `guide/manager/preview.html`.
- `guide/act-guide.pptx` and `guide/manager/manager-guide.pptx` mirror the current detailed decks.
- Capture screenshots, deck data, and WebM: `GUIDE=guide.json node tools/guide_deck.mjs` or `GUIDE=guide.manager.json node tools/guide_deck.mjs`.
- Finish a guide: `python tools/finish_guide.py guide/steps.json` or `python tools/finish_guide.py guide/manager/steps.json`. It reads the files beside `steps.json` (`sections.json` and `demo.webm`), converts `demo.webm` to `demo.mp4`, builds the detailed deck and `preview.html` there, and copies the deck to the short mirror name (`act-guide.pptx` or `manager-guide.pptx`). Use `--out` or `--mirror` to override paths, or `--skip-video` after a `VIDEO=0` capture.
- The MP4 conversion uses the ffmpeg binary from `imageio-ffmpeg`, or `ffmpeg` on `PATH`. If both are missing: `python -m pip install imageio-ffmpeg`.
- The Manager guide uses the live layout: notification toast, queue filters, scoped account information, manager response, note history, notification drawer, reporting, and the 390 px phone layout. The ACT guide shows the Send to Masonville button, its completed state, and the email template image.
- Both videos are silent and use on-screen step or section captions. They use fixture data only.

## Docx reader

- Parser: `docx/docx-parse.js` — no dependency and no server.
- Demo: `docx/index.html`
- Docs: `docx/README.md`

Run from the repo root:

```
python -m http.server 4413 --bind 127.0.0.1
```

Open `http://127.0.0.1:4413/docx/index.html` and choose `tests/fixtures/sample.docx`.

The page reads the document body, paragraphs, runs, headings, lists, tables (including nested tables and formatted cells), comments, tracked changes and links. It shows the visible text and the original text with deletions. It does not upload the file.

Build the docx fixture again with `python tools/make_docx_fixture.py`. Cross-check with the linked Python library with `python tools/docx_crosscheck.py`.

## GitHub upload packages

Each app ships as a zip archive in `release/packages/` and as the same files in a folder. Each zip has the app files at the archive root, with no outer folder. Unzip it at the GitHub repository root, not inside `release/daytona-utility-main/`; the files match existing live paths and replace the originals.

| App | Zip archive | Files | Size | SHA-256 |
|---|---|---:|---:|---|
| ACT Prerelease | `release/packages/ACTPrerelease.zip` | 2 | 6,496,798 bytes | `44ff8689a75733e3473d4475a281f7dae69424718b01d853ac0af0f26d7cc3bd` |
| Manager Console | `release/packages/ManagersConsole.zip` | 19 | 27,534 bytes | `1b89f2c70daae247639c2b16d6bf829996a0ae86465f5424eef475cc4838b1bf` |
| Performance Review Portal | `release/packages/PerformanceReviewPortal.zip` | 13 | 1,143,925 bytes | `75daa593ef4c8c85640ba75e23acb6bb7f340eb88b5a8a460898a1514d48eec0` |

- `ACTPrerelease.zip`: `ACTPrerelease.html` and `ACT101_Email_Assets.payload.txt`.
- `ManagersConsole.zip`: `Managers Console.html`, five CSS files under `assets/css/`, ten JS files under `assets/js/`, and three supporting files under `modules/`.
- `PerformanceReviewPortal.zip`: `index.html`, `PerformanceReviewPortal.html`, `PerformanceReviewReporting.html`, companion bundles, the demo loader, and sample review HTML, DOCX, JSON, and PDF files.

Build or refresh all folders and zips from the live repository copy:

```
python tools/package_github_apps.py
```

Folder hashes, zip hashes, bytes, and entry counts go to `release/packages/MANIFEST.md` and `release/packages/MANIFEST.json`, outside the app folders and zips.

Verify all three zips and their extracted dependencies:

```
python tools/check_package_zips.py --report test-results/zip-smoke/report.json
```

The check verifies that each archive is valid, has the exact package files at the root with safe paths, matches the manifest and live source hashes, and has complete local HTML and loader dependencies. Last result: 12 of 12 checks pass (ACT 2 files, Manager 19 files, Portal 13 files). The ACT package smoke passes 9 of 9, all 36 ACT Playwright tests pass against the live copy, and the package files match the live source hashes; the earlier Manager run passed 6 of 6. Extracted Portal/Reporting zip smoke passes on the rebuilt package: all four packaged HTML pages (`index.html`, `PerformanceReviewPortal.html`, `PerformanceReviewReporting.html`, and the sample October 2026 review HTML) load with HTTP 200, zero local 404s, zero page errors, and the packaged reporting file matches the tested SHA-256 (external scripts, including MSAL, stubbed). Logs and reports are in `test-results/zip-smoke/`.

Run the extracted PerformanceReviewPortal zip browser smoke check:

```
node tools/check_portal_package_smoke.mjs
```

This extracts the Portal zip to a temp folder, loads every packaged HTML page in headless Chromium with external scripts (including MSAL) stubbed, and writes `test-results/zip-smoke/portal-load.json`. It fails on any non-200 page, local error response or failed local request, uncaught page error, hash mismatch, or evaluation error.

Verify that the zip sizes and SHA-256 hashes in the release docs match the manifest (read-only):

```
python tools/check_package_docs.py
```

This check compares `README.md`, `TEST-REPORT-round3.md`, `FINAL-10-REPORT.md`, and `AGENT-BRIEF.md` with `release/packages/MANIFEST.json`. Last result: 8 of 8 checks pass.

Check an unpacked or served ACT package folder:

```
python -m http.server 4432 --bind 127.0.0.1 --directory release/packages/ACTPrerelease
node tools/check_package_split.mjs http://127.0.0.1:4432/ACTPrerelease.html
```

The check verifies the inline payload loader, one hydrated email image, the packaged payload file, and the diagnostics export. It writes `test-results/act-package-smoke/report.json`.

## Agent round table

`agent-roundtable.html` shows the six reviewer seats and the live table-talk conversation for every monitored project. It reads all project folders under `test-results/` every 1.5 seconds through a small local server, so new projects, seats, counts, notes, trackers, and running updates change while work happens.

The local app shelf starts this watcher automatically when it is not already running. To run the round table without the shelf, start the watcher from the repo root:

```
node tools/agent-roundtable-server.mjs
```

Open `http://127.0.0.1:4417/agent-roundtable.html` (or open `agent-roundtable.html` while the watcher runs). The server binds `127.0.0.1` only and makes no live service calls. The server also starts the fix-request watcher automatically. The Watcher inbox card on the page shows new watcher events; run `node tools/team-hub.mjs inbox` to show them in a terminal.

The page is split into markup (`agent-roundtable.html`), styling (`tools/roundtable/roundtable.css`), and fifteen deferred modules under `tools/roundtable/` (`tracker-rules`, `talk-filter-rules`, `core`, `avatars`, `talk`, `charts`, `tracker`, `tracker-dialog`, `horde`, `team-hub`, `bot-crew`, `fix-requests`, `watcher-inbox`, `room`, `boot`). The room uses a vintage Christmas card theme: dark pine walls, fairy lights, snowfall, a small tree, gifts, a candy cane, and holiday accessories on each reviewer avatar. All motion stops when the user prefers reduced motion. Tracker rules have one source, `tools/roundtable/tracker-rules.js`: the page loads it as a script, and `tools/roundtable-tracker.mjs` wraps it for the server and XLSX export. The server uses the shared rules to supply per-app `history` summaries and combined totals. The page renders those summaries and sums them only for the grand total row in Stats by app; browser modules do not copy the rule functions. Table talk filter rules have one source, `tools/roundtable/talk-filter-rules.js`: the page loads it as a script, and the server imports it directly. Search, project, sender and type matching use the same code on both sides. Polls update only what changed, so unchanged polls do not rebuild tables, horde seats, KPIs, or talk notes. Keyboard focus stays on the same control across polls, live updates, archive loads, tracker day-table rebuilds, and scope switches. If a focused note, day row, project link, or seat disappears, focus moves to the nearest sensible remaining control; if all projects or talk notes disappear, focus moves to the Live toggle. Opening `agent-roundtable.html` directly from disk still works while a watcher runs on `127.0.0.1:4417`; the isolated check harness serves over HTTP instead.

Run the repeatable round-table checks with:

```
node tools/check-roundtable.mjs
```

The script copies the page, tools, and project `roundtable/` folders to a temporary directory, starts its own server, runs 278 checks across rules, API, server, workbook, browser focus, layout, storyboard, Team Hub conversation savings, fix requests, the watcher inbox card, the fix-request watcher, the inbox command, and axe-core, and removes the temporary directory.

The local app shelf starts a publisher that publishes a round-table snapshot every 5 minutes to the `roundtable-updates` branch on GitHub (`ROUNDTABLE_PUBLISH_BRANCH` overrides the branch name). Each snapshot is one fresh commit on top of the current `origin/main` tip. Its tree is `origin/main` plus the current `roundtable-published` snapshot, so the branch rules and app files stay current and the branch history stays one commit deep. The publisher replaces the branch with a lease-protected force push and does not commit to `main` or move local branches, so developer commits and pushes on `main` are not interrupted. The GitHub Pages app served from `main` reads snapshot state and media from the `roundtable-updates` branch tree. On GitHub Pages the page checks for a new snapshot every 45 seconds, using one stable snapshot URL so the browser can use raw GitHub's 5-minute cache instead of fetching a fresh copy on every poll. The page shows the snapshot publish time from `meta.json` and shows a warning when the snapshot is older than 15 minutes.

The round table keeps a tracked backup of reviewer reports (`test-results/<app>/final-agents/*.md`) and tracker updates (`test-results/<app>/roundtable/tracker.json`) under `roundtable-backup/`, with a `manifest.json` hash list. Each published snapshot commit carries this backup. Before every publish the publisher recovers missing local files from the backup (local copy first, then the `roundtable-updates` branch), refreshes the backup from current local files, and restores any missing local report or tracker. A local cleanup cannot erase a backup entry: missing source files stay in the backup. Run the backup or restore step by hand when needed:

```
node tools/roundtable-backup.mjs
node tools/roundtable-backup.mjs --restore
node tools/roundtable-backup.mjs --restore --from-branch
node tools/roundtable-backup.mjs --restore --force
```

`--restore` copies missing reports and trackers back from the backup and keeps existing local files. `--force` overwrites existing local files with the backup copy. `--from-branch` first pulls backup files that are missing locally from the `roundtable-updates` branch.

Progress reporting runs in the background every 5 minutes:

```
node tools/watch-team-progress.mjs start
node tools/watch-team-progress.mjs status
node tools/watch-team-progress.mjs stop
```

The watcher posts as `buffy-watch` with new live-log progress, active work and Team Hub notes. If it was stopped, crashed or slept for longer than its saved interval plus 30 seconds, the next update is a catch-up report with every unseen live-log progress entry and stored Team Hub note since the last run, with no 60-minute or item-count limit. Each entry is one line, shortened to 240 characters for live progress and 200 for Team Hub notes. A long catch-up splits into numbered parts under the Team Hub 2,000-character limit. `node tools/check-watch-team-progress.mjs` checks normal, catch-up, backlog, note order and lock cases (36 checks).

- **All projects** is the default scope. The page monitors every discovered project folder (currently `act-managers`, `reporting-suite`, `workforce`, `action-tracker`, `performance-review` and the redacted TOP SECRET project); adding a project folder under `test-results/` with a `roundtable/` or agent report folder makes it appear without a restart. The project buttons switch to one project; the primary project cards (`act-managers`, `reporting-suite` and `workforce`) stay first in the list.
- **Full horde:** the Full horde card shows every reviewer seat in the current scope. In All projects it shows all six reviewer seats for every monitored project; in one project it shows that project's six seats. Each seat shows the reviewer name, report status, and open or fixed count. Select any seat to switch to that project and open that reviewer's report at the table.
- **Bot crew and responses:** the Bot crew and responses card shows every bot declared in a project's optional `test-results/<app>/roundtable/bots.json` with its role, status, latest response, and an expandable full response list. Responses come from that app's `live-log.jsonl` and matching shared Team Hub notes. Working bots get `data-bot-status="live"`, a green highlight and a pulsing state dot; only a fresh session with status `active` or `reviewing` counts as working, while `waiting`, `blocked` and `idle` stay visible with their own labels. Shared Team Hub chats and bots with their session notes are grouped beside the project bots, so bots outside the six reviewer seats and their answers stay visible. Click or press Enter on a bot card to open its responses. `tools/roundtable-log.mjs --agent <id>` accepts the core speakers plus any bot id declared in that app's `bots.json`; `/api/state` exposes the crew as `bots` on each app. The six reviewer seats and horde counts are unchanged.
- **One team across every chat:** the Team Hub lives in `test-results/team-hub/` and renders above the tracker on the round table. Chats post shared notes and presence with `node tools/team-hub.mjs post|presence|leave|status`, the composer, or the `/api/team-hub` endpoint; live totals combine every project tracker plus conversation savings from every chat and refresh on the same 1.5 s poll (and immediately after a tracker or Team Hub save). Conversation savings track working time between each chat's updates in `roundtable/conversation-savings.json` at $50/hour, cap each working gap at 5 minutes, pause while a chat is waiting, idle or blocked, and exclude watcher sessions. Each session row shows its saved hours and dollars. The hub is excluded from the monitored project counts and the horde counts. `test-results/team-hub/PROJECT-TRACKING.md` explains how other bots and chats join. Shared chat notes also appear in Table talk, newest first, with the sender's name, role and a Team Hub label. A note can carry an optional project tag for a project id or name; untagged notes appear in every scope. New notes arrive on the same 1.5 s poll. `/api/state` carries the newest 60 shared notes, and older notes come from `/api/team-hub/notes` only when Table talk needs them.
- **Fix requests for the next agent pass:** the Fix requests card on the round table adds requests through `POST /api/fix-requests` or `node tools/team-hub.mjs request-add`, stores them in `test-results/team-hub/roundtable/fix-requests.json`, and sorts them High → Medium → Low with the oldest request first in each severity. Active requests stay above completed ones. Requests with waiting, queued, pending or stale status move to the open queue automatically, and an in-progress claim older than 30 minutes returns to open with no claimant when the API, CLI, state poll or watcher reads the queue; fresh claims stay in progress. The agent runs `node tools/team-hub.mjs requests` at the start of each pass, claims the first item with `request-claim --id <id> --by Buffy`, finishes it alongside the current task, then runs `request-done --id <id> --note "..."`; repeat until `request-next` returns an empty queue. Every add, claim, completion and reopen also posts a shared Team Hub note so the chat updates automatically. The checks cover the sorting, API, CLI workflow, live card updates, inline validation and axe-core.
- **Fix-request watcher:** the round-table server starts the watcher automatically, so you do not need a second terminal. It polls the queue every second, prints new requests, status updates and reopened requests in the server terminal, and appends them to `test-results/team-hub/roundtable/fix-request-inbox.jsonl`. Run `node tools/team-hub.mjs inbox` to show unread events and mark them read; add `--all` to show every event without marking it read, `--json` for JSON without marking events read, or `--mark-read` with `--json` to mark them read. Only one watcher runs at a time; the server owns it, and a second CLI watcher refuses to start. You can also run `node tools/watch-fix-requests.mjs` directly with `--once`, `--json`, `--interval <ms>`, `--file`, `--state`, `--inbox` or `--no-inbox`. The watcher cannot wake a chat by itself; it makes new requests visible immediately and keeps an inbox file for the next pass.
- **Watcher inbox card:** the Watcher inbox card on the round table shows unread watcher events from `fix-request-inbox.jsonl` and refreshes on the same 1.5 s poll. Each event shows its type, severity, title, status, app, sender, time and details. **Mark all read** updates the shared read cursor, so the CLI and the card stay in sync. The card reads `fixRequestInbox` from `/api/state` and uses `GET` or `POST { "action": "mark-read" }` on `/api/fix-request-inbox`.
- **Live-test notes:** a finding whose status is **Needs live test**, **Needs live testing** or **Live test only** stays in its report as a note. It does not count as open. Seat labels, report metadata and the table subtitle show the note count, and the room badge stays clear when no open finding remains.
- **Table talk height:** on desktop the Table talk card matches the height of the table window (the room card), and the talk list fills the card and scrolls inside it. On narrow screens the cards stack and the talk list keeps its own height.
- **Holding your place:** when new updates arrive, Table talk keeps the selected note or reviewer report, the bubble, and the scroll position. A new-updates button appears at the top of the list and on the storyboard. It shows how many updates are waiting. Opening a waiting note clears its marker and lowers the count. The button opens the newest note, clears the new markers, and moves focus to that note.
- **Table talk history:** `/api/state` sends the newest 60 shared Team Hub notes so the poll stays small as history grows. Older notes load in pages from `/api/team-hub/notes` only when the archive needs them: the archive button loads 20 older updates per click, or fewer near the start of the conversation. A tagged Team Hub note shows its project badge in Table talk. In a single-project scope, Table talk shows that project's tagged notes and all untagged notes, and hides notes tagged for other projects. Opening the archive or using a search or filter still reaches the full Team Hub history.
- **Table talk search and filters:** Table talk has a search box and filters for project, sender and note type. The project filter lists All projects, Team Hub, the monitored projects and custom Team Hub tags. It shows notes from the selected project and Team Hub notes with a matching project or tag. Tags that match a monitored project id or name use that project's filter choice. The All projects option shows every note, and Team Hub shows every Team Hub note. Custom tags named `all` or `team-hub` get their own filter choices, separate from All projects and Team Hub. The type buttons show all notes, fix requests, chat notes or screenshots. Search looks at note text, sender, project and role across the full history. When a search or filter needs Team Hub notes, Table talk asks `/api/team-hub/notes` for only the matching notes, so it does not load every older note into the page. The server and the page use the same filter rules, so they match the same notes. Filters combine. Broad matching results load in pages of 20 with a Load more button, and the summary keeps the full match total shown. Clear filters restores the newest notes and the archive. Changing the project scope or opening a new update clears the filters.
- **Storyboards:** every interface update can carry a before screenshot and an after screenshot under `test-results/<app>/roundtable/screenshots/`. Screenshot path and format rules live in one shared definition, `tools/roundtable-media.mjs`, used by the server, `tools/roundtable-log.mjs`, and the Director skill; check a screenshot with `node tools/roundtable-media.mjs --check <app> <screenshots/file>` (or print the rules with `--rules`). A note with screenshots shows a `Before + after` badge. Clicking any conversation note replaces the Table talk panel with a storyboard for that note: the note text, full-width stacked Before and After frames, and a **Back to Table talk** button. Click a frame to open its screenshot full size in a dialog; Escape closes the dialog and returns focus to that frame. Escape also closes the storyboard and returns focus to the note. Notes without screenshots show a clear placeholder. A screenshot that fails to load shows an error and retries with a fresh request the next time the storyboard opens. The Director skill's Round-table rule requires before screenshots (captured before the interface edit) and after screenshots (captured after the retest at the same viewport) for interface updates; `tools/roundtable-log.mjs` accepts `--before` and `--after` (plus `--before-alt` and `--after-alt`) to attach them to live notes.
- **All-project reporting:** the review room sums seat findings and checks, the table talk merges every project feed with project labels, day dividers (Today, Yesterday, then weekday and date), and “Replying to …” labels for reply notes, and the tracker sums every project's totals. Totals refresh on each poll and immediately after a day save or scope switch; a sequence guard drops older poll responses so a slow poll cannot roll back fresh totals. Tracker **Export XLSX** and **All months** download all projects or the selected project. The all-project workbook adds a Projects table to Summary, a Project column in Daily Report, and a Project column in Live Log.
- **Stats by app:** the Stats by app table shows all-time totals for each project (work items, bug fixes, AI integrations, checks, hours saved, cost saved) plus a total row and each project's logged day count and date range. It covers every logged day, not only the selected month. The month cards and charts above still follow the month selector. Select a project name in the table to switch scope. Unchanged polls keep the same table rows and keyboard focus. A data change rebuilds the table and restores focus to the same project link, or to a remaining project link if that project disappears. Enter or a click on a project name moves focus to the newly selected project link. Historical entries added from the earlier review rounds mark their hours and savings as estimates in the day notes.
- **Day detail:** the **Day** filter in the day-by-day card shows one date. In All projects it lists one row per project for that date with separate Edit/Log actions; in a single project it shows that project's row. Month totals and charts stay on the full month.
- Current primary app reports: all six ACT reports load with a result summary, findings, check counts, and evidence (44 of 44 checks, 15 fixed, 0 open combined across the six reports). The Performance Review Portal final seat reports show 32 fixed and 0 open findings; C-07, C-08 and P-06 closed on 2026-12-16, and live-test notes are not counted as open. The new reporting app role reports show 28 unique locally checkable findings fixed and 0 open. Historical feed entries cover Dec 10–16 for all three projects (48, 17 and 42 feed notes, plus live-log updates), with replies between all six reviewers and Buffy. Current full-history tracker totals: 64 work items, 138 bug fixes, 2 AI integrations, 1,529 checks, 37 hours saved, and $1,850 saved across 11 project-days on 6 logged dates (Dec 10, 11, 14, 15, 16 and 17). Per app: ACT 16 work / 39 fixes / 0 AI / 245 checks / 13 h / $650 (3 days); Workforce 9 / 21 / 1 / 107 / 3 h / $150 (2 days); Performance Review Portal 25 / 74 / 0 / 758 / 21 h / $1,050 (4 days); Action Tracker 14 / 4 / 1 / 419 / 0 h / $0 (2 days); Reporting Suite and TOP SECRET have no tracker entries yet. The new PerformanceReviewReporting manager workspace has six role reports (`ui`, `ux`, `security`, `data-engineer`, `horde`, `dev`) with 28 unique locally checkable findings fixed and 0 open; live-test notes remain notes only. Its before/after screenshots are `test-results/performance-review/roundtable/screenshots/reporting-before.png` and `reporting-after.png`.
- Selecting a reviewer seat shows that reviewer's current report result summary with check count, fixed and open totals, and evidence count. It refreshes when the report file changes. Selecting a table-talk note replaces Table talk with a before/after storyboard for that note; Back or Escape returns to the list and the note.
- Seat reports: `test-results/<project>/final-agents/<seat>.md` and matching `probe.json` files. These reports are backed up under `roundtable-backup/test-results/<project>/final-agents/`.
- Project talk and live log: `test-results/<project>/roundtable/feed.json` and `live-log.jsonl`.
- Trackers: `test-results/<project>/roundtable/tracker.json` (one file per project; a project without a file shows zeros until its first save). Trackers are backed up under `roundtable-backup/test-results/<project>/roundtable/tracker.json`.
- Primary app metadata: `test-results/act-managers/roundtable/app.json`.

Log a running update while work happens:

```
node tools/roundtable-log.mjs --app act-managers --agent buffy --kind progress --text "Checking the account queue."
```

Poll the page state at `http://127.0.0.1:4417/api/state` (`appCount`, combined `tracker`, and per-project `apps` with `history` day-count, date-range, and total summaries), the log at `/api/log?app=act-managers`, or the tracker at `/api/tracker?app=all` or `/api/tracker?app=act-managers`. Each single-project tracker and save response includes the same `history` summary; a save also returns the new `combinedTracker`. Static page assets are served from `/tools/roundtable/` by allowlist, and unknown asset paths return 404. The page also exports an XLSX workbook at `/api/export.xlsx?app=all` or `?app=<id>` with `month=YYYY-MM` or `all=1`.
