# Agent Command - Copilot pack

A separate Copilot package for the same process as the Freebuff skill `agent-command`.
It gives you one lead agent, six specialist agents, one shared skill and a state helper.

## What is in this pack

```text
.github/
  copilot-instructions.md          # short entry rule for Copilot
  agents/
    agent-command.agent.md         # Lead / orchestrator (start here)
    agent-scout.agent.md           # read-only recon and skill lookup
    agent-builder.agent.md         # app, code and docs changes
    agent-data.agent.md            # Power BI and data work
    agent-qa.agent.md              # tests, regression and end-user passes
    agent-guard.agent.md           # security, performance, a11y
    agent-release.agent.md         # gate, package, docs, alert
  skills/agent-command/
    SKILL.md                       # mirrored from .agents/skills/agent-command
    CARD.md
    references/
      roles.md
      workflow.md
      state-and-handoff.md
    scripts/agent_state.py
```

The `.github/agents/*.agent.md` files use the standard custom agent format: `name` and `description` in YAML front matter, then instructions. They leave `model` and `tools` unset so each Copilot client can use its own model and available tools. No model ID is hardcoded.

## Install in a repo

Copy these three items into the repo root `.github/` folder:

- `.github/agents/` (all seven `*.agent.md` files)
- `.github/skills/agent-command/`
- `.github/copilot-instructions.md` (merge it if the target repo already has one)

PowerShell example, run from the target repo root:

```powershell
$pack = "C:\path\to\pbi-factory\agent-packs\copilot\.github"
New-Item -ItemType Directory -Force .github | Out-Null
Copy-Item "$pack\agents" ".github\" -Recurse -Force
Copy-Item "$pack\skills" ".github\" -Recurse -Force
Copy-Item "$pack\copilot-instructions.md" ".github\" -Force
```

Bash example:

```bash
pack="/path/to/pbi-factory/agent-packs/copilot/.github"
mkdir -p .github/agents .github/skills
cp -R "$pack/agents/." .github/agents/
cp -R "$pack/skills/." .github/skills/
cp "$pack/copilot-instructions.md" .github/copilot-instructions.md
```

This pack is separate on purpose. Copying it into `.github/` turns it on for this repo. This repo keeps an active copy installed under `.github/` (agents, mirrored skill and `copilot-instructions.md`) so GitHub Copilot reads it from the default branch. Keep all copies in sync after edits to the Freebuff version:

```bash
uv run --no-project python -I tools/package_agent_command.py
```

Use `--check` to verify without writing. The command also syncs and checks the installed `.github/` copy in this repo.

## Use it

### VS Code / Copilot app

1. Open the Chat view.
2. Pick `Agent Command` from the agent dropdown.
3. Type the goal, or type `agent command: <goal>`.
4. For a new chat on the same machine, type `agent command resume <run-id>`. The state is in `.agent-runs/<run-id>/` if the folder still exists.
5. When a model switch is suggested, change the model in the chat picker and send the resume prompt. The saved handoff and git snapshot protect progress.

### Copilot CLI

Run from the repo root:

```bash
copilot --agent agent-command -p "agent command: <goal>"
```

Resume with:

```bash
copilot --agent agent-command -p "agent command resume <run-id>"
```

The CLI discovers custom agents in `.github/agents` and skills in `.github/skills`, `.agents/skills` or `.claude/skills`. On Windows, run the state helper directly with `uv run --no-project python -I .github/skills/agent-command/scripts/agent_state.py <command>` if bash variables are not convenient.

### Copilot cloud agent (GitHub)

1. Commit and merge the `.github/` files into the default branch.
2. In the agents tab or an issue, pick `Agent Command` from the agent dropdown.
3. Cloud sessions start from a fresh clone. `.agent-runs/` is git-ignored and is not carried between cloud sessions by default. Within one task run, state files persist. To move a run to another cloud session, paste the handoff text into the prompt, or commit the specific state and handoff files on the task branch:

   ```bash
   git add -f .agent-runs/<run-id>/state.json .agent-runs/<run-id>/handoff.md
   ```

   Do this only when the user wants the state on the branch. Do not commit the whole folder by default.

### Model picking

- The lead and role files describe a tier: Light, Standard or Deep. Pick a matching model in the client.
- If the client supports a `model:` field in agent front matter, add it to the role file. Use the exact model name or ID shown in that client. Do not guess.
- The agent does not switch models by itself. It saves a handoff, prints `MODEL SWITCH SUGGESTED`, and waits. If you stay on the current model, reply `continue`; the override is logged.
- After a switch, the agent resumes with `agent command resume <run-id>`, checks branch, HEAD and dirty-file drift, reruns the smallest check for the last changed area, and only then continues.

## Roles

| Agent | Tier | Use when |
| --- | --- | --- |
| Agent Command | Deep (Light for state) | Start, route, gate, switch prompts, final report |
| Agent Scout | Light | Facts, files, skill/agent lookup, docs inventory |
| Agent Builder | Standard | App/code/docs changes and fixes |
| Agent Data | Deep/Standard | Semantic model, DAX, PBIR, Power BI ops |
| Agent QA | Standard/Deep | Tests, regression, persona passes, findings |
| Agent Guard | Deep | Security, performance, accessibility, threat model |
| Agent Release | Standard/Light | Gate, package, docs, demo deck, alert |

Each role reads `.github/skills/agent-command/references/roles.md` for its full contract. The Lead uses only the roles the task needs and records skipped stages with a reason.

## State and branch notes

- Run files: `.agent-runs/<run-id>/state.json`, `history.jsonl`, `handoff.md`.
- The state helper is stdlib-only and works on Windows, Linux and macOS. Run it from the repo root.
- Add `.agent-runs/` to `.gitignore` in repos that do not have it yet.
- The git snapshot records branch, base branch, HEAD, remote URL (without credentials) and dirty files. Resume compares them with the live worktree and flags drift.
- No commit, push, deploy, publish or alert happens unless the run parameters and the user allow it.

## Keep in sync

The source of truth for the shared skill is `.agents/skills/agent-command/` in this repo. Run `tools/package_agent_command.py` after editing it. It copies the skill and replaces `.agents/skills/` paths with `.github/skills/` for the Copilot pack, then installs the pack under this repo's `.github/`. `--check` reports drift and validates the pack and the installed copy.

Repeatable checks: `uv run --no-project python -I tests/test_agent_command.py` runs the helper lifecycle in a temporary git repo and tests pack/installed sync in a temporary copy, then checks this repo's pack.
