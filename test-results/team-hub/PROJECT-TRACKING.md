# Project Tracking — Shared Team Hub

This folder is the shared working memory for every chat and bot on this project.
Use it so two chats do not drift apart: each chat posts a short note and keeps its
presence fresh, and `agent-roundtable.html` shows the same team state to everyone.

## Where things live

| Path | Purpose |
|---|---|
| `test-results/team-hub/roundtable/feed.json` | Shared notes across chats, newest first. Each note has `id`, `ts`, `from`, `role`, `session`, optional `project`, and `text`. |
| `test-results/team-hub/roundtable/sessions.json` | Active/recent chats and bots with `id`, `label`, `role`, `status`, `summary`, `updatedAt`. Fresh for 5 minutes. |
| `test-results/team-hub/roundtable/fix-requests.json` | Fix requests for the next agent pass, sorted High → Medium → Low then oldest first. Each has `id`, `severity`, `title`, `details`, `app`, `from`, `status`, `claimedBy`, `resolution` and timestamps. |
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

## Working agreement

- Post one short note when you start a work slice, when you finish it, and when you hand off.
- Keep notes plain and factual: what changed, what passed, what is next, and which files.
- Keep `session` stable for a chat so notes and presence line up.
- Do not overwrite another chat's note. Append through the CLI or API.
- Check the fix-request queue at the start of each pass and work items in severity order,
  updating each request's status as you go.
- Live totals in the Team Hub section come from every monitored project's
  `roundtable/tracker.json`; update your project's daily tracker entry as you go.
- Use `status: "reviewing"`, `"waiting"` or `"blocked"` when another chat needs to know
  you are not actively editing. Sessions older than five minutes show as recent until refreshed.

## Current project state

- Active focus: `release/daytona-utility-main/PerformanceReviewReporting.html` — manager
  view that combines PerformanceReviewPortal review history, the LiveLeaderboard and
  the Zenith team dashboard, filtered to the signed-in manager's team using the same
  rules as Managers Console.
- Round table: six reviewer seats stay untouched for the three monitored projects
  (`act-managers`, `workforce`, `performance-review`). The Team Hub is the shared
  cross-chat layer above those projects.
- Tracked work, checks and savings live in each project's `roundtable/tracker.json`;
  the hub totals update on the next poll.
- Release work stays local only: local repo, local package folder and manifest.
- Local shelf (2026-12-17): ACT, Manager Console and the Portal skip Microsoft sign-in with local test data; shelf checks 49/49. ACT Cadence visibility loads records for either Cadence Rep (`cr714_accountrep`) or Retention Rep (`cr714_retentionrep`); focused Cadence tests 4/4, ACT smoke/list 10/10.
- Closure state (2026-12-17): `PerformanceReviewReporting.html` is 194,245 bytes, SHA-256 `b33138eeb8a059ad0998eba16c7c257533a4ee8868a1753cd8544762dcceb858`; the rebuilt `PerformanceReviewPortal.zip` has 13 entries, 1,114,861 bytes, SHA-256 `a003a7b6febda3dfe14410de1e3b69e1267acd2aa16b8c285219b402f7dcfd66`. Checks: app 129/129, round table 134/134, zip 12/12, app skills 21 with no problems. Six reporting role reports show 28 unique locally checkable findings fixed and 0 open; live-test notes stay notes.
- Stats after the 2026-12-16 day (work 9, fixes 28, AI 0, checks 275 = 129 + 134 + 12, 8 h, $400): combined totals 46 work / 134 fixes / 1 AI / 1,088 checks / 37 h / $1,850 across 8 project-days on 5 dates (Dec 10, 11, 14, 15, 16); Performance Review Portal 25 / 74 / 0 / 758 / 21 h / $1,050 across 4 days.
- Shared hub notes remain in `test-results/team-hub/roundtable/feed.json`; active chats register presence while working and call `node tools/team-hub.mjs leave --id <chat>` when they pause so `sessions.json` is empty between chats.
