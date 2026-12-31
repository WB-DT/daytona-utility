# CARD - agent-command

- Owner: Buffy (agent). Approver: user.
- Use when: One goal needs several roles, or work must move across chats, models or branches.
- Inputs: Goal, scope, constraints, project files, git branch, prior run id.
- Output: `.agent-runs/<run-id>/` state, history and handoff; routed results; final report.
- Proof: State helper validates; every stage has a status; skipped stages have reasons; checks are recorded; model switch prompts leave a clean checkpoint; Copilot pack matches the Freebuff skill.
- Limits: No commit, push, deploy, publish or email unless allowed in parameters. No model switch by the agent. No secrets in state. No new agent installed without approval.
- Failures that count: A skipped stage with no reason; a passed stage with a failed check hidden; a model switch prompt with no saved handoff; a resume that ignores branch, HEAD or dirty-file drift; a subagent claimed but not run; a write outside the allowed scope.

## Eval

- Case: Run a docs-style task through intake, recon, execute, switch prompt, resume and close in a temporary git repo; then validate the run and check the Copilot pack.
- Pass rule: State validates; `switch-prompt` saves a handoff and marks the run waiting; `resume` reports dirty-file drift; a skipped stage without a note fails; the Copilot pack check passes.
- Result: pass on 2026-12-31: helper lifecycle smoke test passed in a temporary git repo (skip gate, switch prompt, drift resume, validate, model lock); live run created, checkpointed and validated in this repo; `tools/package_agent_command.py --check` passed for the pack and installed `.github` copy; Copilot CLI loaded `Agent Command` and resumed the live run from its handoff. Repeatable test: `uv run --no-project python -I tests/test_agent_command.py` (3 tests pass).
