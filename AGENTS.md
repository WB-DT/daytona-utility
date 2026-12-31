<!-- kit:powerbi:start -->
# AGENTS.md

## Project

- pbi-factory: a reusable template for agent-driven Power BI delivery (requirements → semantic model → report → publish).
- Environment, PBIX onboarding and service operations are packaged in the skill `.agents/skills/powerbi-factory-ops` (`SKILL.md`, `references/prerequisites.md`, `scripts/`).
- At the start of a session, run `.\.agents\skills\powerbi-factory-ops\scripts\check-prereqs.ps1` and stop if a required tool is missing. Details: `.agents/skills/powerbi-factory-ops/references/prerequisites.md`.
- Tool stack, PBIX→PBIP spec and az/fab choice: `.agents/skills/powerbi-factory-ops/SKILL.md`.
- Windows + PowerShell first. Bun is the JS runtime: Node is optional, so use `bun x` instead of `npx` and `bun add -g` instead of `npm i -g`. Use `uv` for Python (there is no system Python).

## Skills and tool routing

Skills live in `.agents/skills/`. Read the `SKILL.md` first, then the reference file it points to, before you act.

| Intent | Skill | Primary tool |
|---|---|---|
| One trigger for a whole run: roles, model switch prompts, cross-chat handoff | `.agents/skills/agent-command` | `scripts/agent_state.py`; routes to the skills in this table |
| New report: requirements, page plan, approval | `.agents/skills/powerbi-report-cli` mode `planning` | writes `_brief/report-spec.md`, then STOP for approval |
| Look and feel: archetype, charts, theme, accessibility | `powerbi-report-cli` mode `design` | Design Brief (no file edits) |
| Edit, validate, preview or screenshot PBIR | `powerbi-report-cli` mode `authoring` | `powerbi-report-author` (`catalog`, `formatting`, `expr`, `validate`, `preview`) |
| Publish, download or rebind a report | `powerbi-report-cli` mode `management` | `az rest` + `powerbi-report-author pack/unpack` |
| Tables, measures, DAX, relationships, refresh, deploy model | `.agents/skills/powerbi-semantic-model` | Power BI Modeling MCP (Tier 1), else TMDL on disk |
| Check or install the toolchain | `.agents/skills/powerbi-factory-ops` (check prerequisites) | `scripts/check-prereqs.ps1` |
| Convert a PBIX to PBIP | `powerbi-factory-ops` (convert PBIX to PBIP) | `scripts/pbix2pbip.py` (Desktop + Modeling MCP, data cache included) |
| Browse service, download report/model definitions, batch export, copy, promote, refresh | `powerbi-factory-ops` (service operations) | `fab` (`fab api -A powerbi` for Power BI REST). Binary PBIX/PDF download: `az rest --output-file` |

Rules:

- For multi-role or cross-chat work, start with `.agents/skills/agent-command` (`agent command: <goal>`). It wraps these workflows; it does not replace them. Run state: `.agent-runs/<run-id>/` (git-ignored). Copilot pack: `agent-packs/copilot/`.
- Work on PBIP (PBIR + TMDL), never PBIX. If only a PBIX exists, convert it with the `powerbi-factory-ops` skill (`uv run --no-project python -I .agents/skills/powerbi-factory-ops/scripts/pbix2pbip.py <pbix> <out>`; data cache included). A legacy-layout PBIX also needs one Save in Desktop to upgrade to PBIR. After any Desktop save, check that `$schema` is still in `.pbip` and `definition.pbir`.
- Use `powerbi-report-author preview --host desktop` for Desktop. Run `powerbi-desktop` directly only for diagnostics. Never reload while Desktop has unsaved user edits.
- Resolve workspace and item IDs by listing and filtering. Never guess GUIDs.
- The tenant is PRODUCTION. Read-only by default (GET, `fab ls/get/find/exists/desc`). Any write (import, cp, mv, rm, deploy, refresh, set) needs explicit user approval for that action.
- On Windows set `$env:PYTHONIOENCODING='utf-8'` before `az` (cp1252 drops accented names).
- A model deploy is not idempotent. Check for an existing model with the same name first.
- Keep everything local unless the user explicitly asks to publish. Never change RLS role membership.
- Use `az login` plus `--resource https://api.fabric.microsoft.com` for Fabric REST. For Power BI REST, use `https://analysis.windows.net/powerbi/api`.
- Write screenshots to `_screenshots/` (git-ignored). Briefs go in `_brief/`.

## Memory

- Memory holds what a future session cannot recover from the repo or config: decisions and why, tested rules, traps, current focus, open follow-ups.
- `MEMORY.md` is a short index preloaded into the agent (first 200 lines / 25 KB); put topic detail in `.agents/memory/<topic>.md` and link it.
- Write when asked or clearly worth remembering; edit in place, delete stale entries; tag `[verified YYYY-MM-DD]` or `[unverified]`.
- Check relevant memory before acting; re-check unverified or old entries. Only the main agent edits memory; sub-agents report candidate notes.
- `MEMORY.md` index: compact, edited in place; durable facts only (stable conventions, key decisions, reusable validation patterns, active follow-ups, artifacts that matter beyond one task).
- Daily log: a `## Daily Log` section at the end of `MEMORY.md`, append-only within the active day under one `### YYYY-MM-DD` heading. Keep it short; it counts toward the preload cap. After each implementation, append one short entry: what changed, validation, next context if needed.
- On the first substantive task of a new day, distill the previous day's log: move durable facts into the `MEMORY.md` index sections or `.agents/memory/` topic pages, delete that day's entries, then start the new day's heading.
- Past sessions: SQLite `~/.pbi-agent/sessions.db` (`PBI_AGENT_SESSION_DB_PATH` overrides). Query read-only (`uv run python`, `sqlite3.connect("file:<path>?mode=ro", uri=True)`); never write. `sessions(session_id, directory, title, updated_at)` with `directory` = lowercased absolute workspace path; `messages(session_id, role, content, created_at)`; `observability_events(session_id, event_type, tool_name, tool_input_json, tool_output_json, error_message)` (large). Use `?` params, narrow columns, `substr`, `LIMIT`.

## TODO

- Keep a checklist in `TODO.md`. Tick each item when it's done, and add anything new you find.
- `TODO.md` is session-only; reset if complete, append if unfinished.
- Bullets: `- [ ]` pending, `- [>]` in progress, `- [x]` done, `- [!]` blocked, `- [-]` dropped. Keep it updated.

## Communication

- Be concise; state the approach before non-trivial edits.
- After work, summarize: what changed, files touched, validation (or why skipped), remaining risk, next steps.
<!-- kit:powerbi:end -->
