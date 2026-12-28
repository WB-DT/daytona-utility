# Project Tracking — Shared Team Hub

This folder is the shared working memory for every chat and bot on this project.
Use it so two chats do not drift apart: each chat posts a short note and keeps its
presence fresh, and `agent-roundtable.html` shows the same team state to everyone.

## Where things live

| Path | Purpose |
|---|---|
| `test-results/team-hub/roundtable/feed.json` | Shared notes across chats, newest first. Each note has `id`, `ts`, `from`, `role`, `session`, optional `project`, and `text`. |
| `test-results/team-hub/roundtable/sessions.json` | Active/recent chats and bots with `id`, `label`, `role`, `status`, `summary`, `updatedAt`. Fresh for 5 minutes; only fresh `active` or `reviewing` sessions count as working. |
| `test-results/team-hub/roundtable/conversation-savings.json` | Per-conversation live savings ledger with `activeMs`, `lastAt`, `lastWorking`, `days` and `label`/`role`. Working gaps cap at 5 minutes at $50/hour; waiting pauses the clock; watcher sessions are excluded. |
| `test-results/team-hub/roundtable/fix-requests.json` | Fix requests for the next agent pass, sorted High → Medium → Low then oldest first. Each has `id`, `severity`, `title`, `details`, `app`, `from`, `status`, `claimedBy`, `resolution` and timestamps. Waiting/queued/pending/stale statuses map to `open`; claims older than 30 minutes requeue automatically. |
| `test-results/team-hub/roundtable/live-log.jsonl` | Append-only record of every hub note, presence change and fix-request change. |
| `test-results/team-hub/roundtable/app.json` | Marks this folder as the shared Team Hub; it is not counted as a reviewed app. |
| `tools/team-hub.mjs` | CLI helpers for posting notes, presence, reading status and working the fix-request queue. |
| `tools/roundtable-fix-requests.mjs` | Shared fix-request rules and file operations used by the server, CLI and checks. |

The round-table server reads these files on every `/api/state` poll (about 1.5 s),
so any change appears live in the **One team across every chat** section of
`agent-roundtable.html` without a restart.

## How another chat or bot joins

```bash
# 1. Register this chat so other chats see who is working and on what.
node tools/team-hub.mjs presence --id chat-reporting --label "Reporting app chat" \
  --role "Dev" --status active --summary "Building PerformanceReviewReporting.html"

# 2. Post a short update (also available with --text - to read stdin).
node tools/team-hub.mjs post --from "Dev" --role "Developer" \
  --session chat-reporting --project reporting-suite \
  --text "Team Hub section added; manager reporting shell next."

# 3. When the chat pauses or ends, remove the session.
node tools/team-hub.mjs leave --id chat-reporting

# 4. Read the shared state as JSON.
node tools/team-hub.mjs status
```

Direct file edits work too: append or prepend a note object to `feed.json` under
`messages`, or add a session object to `sessions.json`, using the shapes above.
Keep JSON valid and write files whole (or through the CLI) to avoid partial reads.
The HTTP API is also available on the local round-table server:
`GET /api/team-hub` returns the current hub state, and `POST /api/team-hub` accepts
`{ "type": "note", "from": "...", "role": "...", "project": "...", "text": "...", "session": "..." }` (`project` is optional)
or `{ "type": "presence", "id": "...", "label": "...", "role": "...", "status": "active", "summary": "..." }`.

A note with no `project` tag shows in every Table talk scope. In a single-project
scope, Table talk also shows notes tagged for that project and hides notes tagged
for other projects.

## Fix requests for the next agent pass

Use the **Fix requests** card at `http://127.0.0.1:4417/agent-roundtable.html` or the
CLI to send a fix request to the next agent pass. Requests are sorted by severity
(High, Medium, Low) and oldest first within the same severity; active work stays
above completed items. Each change also posts a shared Team Hub note.

```bash
# List the active queue (JSON, sorted by severity). Add --all to include done items.
node tools/team-hub.mjs requests

# Add a request for the agent.
node tools/team-hub.mjs request-add --severity high --title "Save drops the manager note"   --details "Steps to reproduce..." --app act --from "QA" --session chat-reporting

# Start of each pass: claim the top item, finish it with the current task, mark it done.
node tools/team-hub.mjs request-next
node tools/team-hub.mjs request-claim --id <id> --by "Buffy"
node tools/team-hub.mjs request-done --id <id> --note "Fixed and checked; 15/15 passed."
node tools/team-hub.mjs request-reopen --id <id>
```

**Agent workflow:** at the start of every pass run `requests` (or `request-next`),
claim the first active item, finish it alongside whatever else is in progress, mark
it done with a short result note, and repeat until the queue is empty. The same
operations are available over HTTP at `GET /api/fix-requests` and
`POST /api/fix-requests` with `{ "action": "add" | "claim" | "done" | "reopen" | "edit", ... }`.
Requests with status `waiting`, `queued`, `pending` or `stale` enter the open queue
automatically. An in-progress claim older than 30 minutes is requeued with
`requeuedAt` and `requeueReason` when the API, CLI, state poll or watcher reads the
queue; recent claims stay in progress.

## Working agreement

- Post one short note when you start a work slice, when you finish it, and when you hand off.
- Keep notes plain and factual: what changed, what passed, what is next, and which files.
- Keep `session` stable for a chat so notes and presence line up.
- Do not overwrite another chat's note. Append through the CLI or API.
- Check the fix-request queue at the start of each pass and work items in severity order,
  updating each request's status as you go.
- Live totals in the Team Hub section combine every monitored project's
  `roundtable/tracker.json` with conversation savings from every non-watcher chat;
  update your project's daily tracker entry and post progress notes as you go so both
  totals stay current. Each working gap caps at 5 minutes at $50/hour; each session row
  shows its saved hours and dollars.
- Use `status: "reviewing"` while verifying work, and `"waiting"` or `"blocked"` when
  another chat needs to know you are not actively editing. Only fresh `active` or
  `reviewing` sessions show as working; waiting and blocked sessions stay visible with
  their own labels, and waiting pauses conversation savings. Sessions older than five
  minutes show as recent until refreshed.

## Current project state

- Active focus: `release/daytona-utility-main/PerformanceReviewReporting.html` — manager
  view that combines PerformanceReviewPortal review history, the LiveLeaderboard and
  the Zenith team dashboard, filtered to the signed-in manager's team using the same
  rules as Managers Console.
- Round table: six reviewer seats stay untouched for the monitored projects
  (`act-managers`, `reporting-suite`, `workforce`, `action-tracker`,
  `performance-review`, `top-secret`). The Team Hub is the shared cross-chat layer
  above those projects.
- Progress watcher (2026-12-18): `node tools/watch-team-progress.mjs start|stop|status`
  posts the 5-minute reporting as `buffy-watch`. After a stop, crash or sleep it posts a
  catch-up report with every unseen live-log progress entry and stored Team Hub note
  since the last run, even when older than 60 minutes, with no item-count limit; long
  reports split into numbered notes under the 2,000-character Team Hub limit. Each entry
  is shortened to one line (240 characters live, 200 Team Hub). Checks:
  `node tools/check-watch-team-progress.mjs` 36/36 (including 8-item and 2,510-item
  backlog tests: 2,005 live entries and 505 Team Hub notes; parts post in reverse so part 1 is
  the newest note); `node tools/check-roundtable.mjs` 278/278
  (the storyboard check waits for older Team Hub notes to load); `tests/roundtable-live.spec.js` 2/2 runs
  (`--repeat-each=2`).
- ACT fix request `fix-mxs0a9n5-82iwj` (2026-12-18): MVGO Catalog and Flow sales calls send
  `ISLead`; the Catalog request keeps the Catalog team owner. `ACTPrerelease.html` and the
  rebuilt `ACTPrerelease.zip` (6,486,093 bytes, SHA-256 `d5cab42284e7ada48ecf4b44b01ab3a081585b3fe521e81b8077655d29f36c15`)
  have zero `ISReq` references. `tests/act-masonville.spec.js` 6/6, package-backed ACT run 29/29,
  ACT package split smoke 9/9, and zip checks 12/12 pass.
- Tracked work, checks and savings live in each project's `roundtable/tracker.json`;
  the hub totals update on the next poll.
- Release work stays local only: local repo, local package folder and manifest.
- Local shelf (2026-12-17): ACT, Manager Console and the Portal skip Microsoft sign-in with local test data; shelf checks 49/49. ACT Cadence visibility loads records for either Cadence Rep (`cr714_accountrep`) or Retention Rep (`cr714_retentionrep`); focused Cadence tests 4/4, ACT smoke/list 10/10.
- Closure state (2026-12-17): `PerformanceReviewReporting.html` is 194,245 bytes, SHA-256 `b33138eeb8a059ad0998eba16c7c257533a4ee8868a1753cd8544762dcceb858`; the rebuilt `PerformanceReviewPortal.zip` has 13 entries, 1,114,861 bytes, SHA-256 `a003a7b6febda3dfe14410de1e3b69e1267acd2aa16b8c285219b402f7dcfd66`. Checks: app 129/129, round table 134/134, zip 12/12, app skills 21 with no problems. Six reporting role reports show 28 unique locally checkable findings fixed and 0 open; live-test notes stay notes.
- Package state (2026-12-18): `PerformanceReviewPortal.zip` rebuilt from the current live Portal files — 13 entries, 1,128,571 bytes, SHA-256 `cb54a1c9e0b808806205026f1ea7726a6e3b779348fbeb0a59891fae810e32bd`. Zip check 12/12; extracted browser smoke pass on all 4 packaged HTML pages (`test-results/zip-smoke/portal-load.json`); package doc check 8/8.
- Live totals add conversation savings to tracker totals on each poll; watcher sessions are excluded.
- Tracker totals (live, 2026-12-17 data): combined totals 64 work / 138 fixes / 2 AI / 1,529 checks / 37 h / $1,850 across 11 project-days on 6 dates (Dec 10, 11, 14, 15, 16, 17). Per app: ACT 16 / 39 / 0 / 245 / 13 h / $650 (3 days); Workforce 9 / 21 / 1 / 107 / 3 h / $150 (2 days); Performance Review Portal 25 / 74 / 0 / 758 / 21 h / $1,050 (4 days); Action Tracker 14 / 4 / 1 / 419 / 0 h / $0 (2 days); Reporting Suite and TOP SECRET 0.
- Shared hub notes remain in `test-results/team-hub/roundtable/feed.json`; active chats register presence while working and call `node tools/team-hub.mjs leave --id <chat>` when they pause so `sessions.json` is empty between chats.
