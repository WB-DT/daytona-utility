# Agent command workflow

This repo has one multi-role entry point: `agent-command`.

- For a multi-step, multi-role or resumable task, select the `Agent Command` custom agent in `.github/agents/agent-command.agent.md`, or load the `agent-command` skill in `.github/skills/agent-command/SKILL.md`.
- Start or resume a run with `.github/skills/agent-command/scripts/agent_state.py` (use `uv run --no-project python -I` if `uv` is available, else `python`).
- Read `.github/skills/agent-command/references/roles.md`, `workflow.md` and `state-and-handoff.md` before planning or checkpointing.
- Save state before a model switch or chat handoff. Show the model switch prompt and wait for the user. Never switch models silently.
- `AGENTS.md` and the project's own rules remain authoritative. Do not commit, push, deploy, publish or send messages unless the run parameters and the user allow it.
