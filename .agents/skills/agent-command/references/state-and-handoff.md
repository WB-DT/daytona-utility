# State and handoff

The run state is a set of small local files. It keeps the goal, parameters, history, plan, checks and git snapshot across chats, models and branches.

## Files

```text
.agent-runs/
  <run-id>/
    state.json     # current plan, parameters, model tier, git snapshot, checks
    history.jsonl  # append-only event log
    handoff.md     # generated resume brief for a person or a new chat
```

`.agent-runs/` is git-ignored in this repo. The files stay on the machine and survive chat and model changes. Do not hand-edit state or history; use the helper.

## Helper

Run from the repo root:

```bash
uv run --no-project python -I .agents/skills/agent-command/scripts/agent_state.py <command>
```

On Windows PowerShell, use the same command on one line. If `uv` is missing, use `python`.

### Commands

- `init --goal "..." --slug short-name --tier deep --scope "..." --done-when "..." --constraint "..." --param key=value`
  Starts a run. Safe defaults: local writes only; commit, push, publish/deploy and notify/email are off.
- `checkpoint --run latest --stage execute --status passed --role builder --tier standard --note "..." --check "build=pass" --next "Run tests"`
  Saves progress, checks, artifacts, risks and a fresh git snapshot. Writes `handoff.md`.
- `switch-prompt --run latest --to-tier light --reason "..." --next-stage close`
  Saves a handoff, marks the run `awaiting-model-switch`, and prints the model switch block.
- `resume --run latest`
  Prints the brief and compares saved git state with the live worktree. Use `--json` for machine-readable output.
- `status` / `brief`: aliases for `resume`.
- `list`: lists runs, newest first.
- `validate --run latest`: checks state structure, plan and history.

## Parameters

| Key | Default | Meaning |
| --- | --- | --- |
| `scope` | empty | What is in and out of scope |
| `done_when` | empty | The done rule |
| `constraints` | `[]` | Hard limits, added with `--constraint` |
| `writes_allowed` | `true` | Local file edits |
| `commit_allowed` | `false` | Git commits |
| `push_allowed` | `false` | Git push or remote branch changes |
| `publish_allowed` | `false` | Deploy, publish or production writes |
| `notify_allowed` | `false` | Send email or chat alerts |
| `model_prompt` | `true` | Ask before a model tier switch |
| `model_lock` | `false` | Never ask for a switch this run |

Change a parameter only when the user asks. Record the reason in the history event note.

## Moving between chats and models

1. Save a checkpoint before the move. Close the current stage if it is finished; use `--status skipped --note "<reason>"` for a stage that does not apply.
2. Run `switch-prompt` when the next work fits another tier. Show the block. Wait for the user.
3. In the new chat or on the new model, use the resume prompt:

   ```text
   agent command resume <run-id>
   ```

   Copilot: select the `Agent Command` agent first, then use the same prompt.

4. Read the brief. Check `Resume check` for branch, HEAD and dirty-file drift. If anything changed, inspect `git status`, `git diff` and `git log` first.
5. Rerun the smallest check for the last changed area. Record it:

   ```bash
   ... checkpoint --run <run-id> --tier <actual-tier> --event resume --check "resume=pass" --note "Resumed after model switch"
   ```

6. Continue at the next action. Do not repeat finished stages.

## Moving between branches or machines

The git snapshot stores the branch, base branch, HEAD, remote URL and dirty files at each checkpoint.

- At `init`, pass `--base-branch <branch>` if the work must start from a specific branch.
- Do not switch branches or worktrees while there are uncommitted edits unless the user asks. Record the move with `checkpoint --event branch_changed --note "..."` after you compare state.
- Work on a task branch when the user asks for branch isolation. Never force-push or reset hard.
- Do not commit or push unless `commit_allowed` or `push_allowed` is true and the user asked for that action.
- To hand off across machines or to Copilot cloud, the code branch is the main carrier. If the user wants the run state on the branch too, add it with `git add -f .agent-runs/<run-id>/state.json .agent-runs/<run-id>/handoff.md` and commit it on that branch. Do not add the whole `.agent-runs/` folder by default.
- If the state folder is missing on the other machine, paste the handoff text into the new chat and start from the branch state. The handoff has the goal, parameters, plan, checks and next step.
- Record a remote URL without credentials. The helper strips `user:pass@` from HTTP(S) remotes.

## Drift rules on resume

- **Branch changed**: stop and confirm which branch is correct before editing.
- **HEAD changed**: inspect `git log --oneline <saved>..HEAD` and `git diff <saved>..HEAD`; rerun the targeted check.
- **Dirty files changed**: inspect `git diff -- <paths>` for the changed files; check that no new work overlaps the task.
- **Worktree path changed**: this is normal for a second clone. Confirm the branch and HEAD match.
- **No drift**: still rerun the smallest check if a model or chat changed.

## State hygiene

- Keep secrets, tokens, passwords and customer data out of state, history and handoff files.
- Use relative paths in notes and artifacts where possible.
- Do not edit `state.json` or `history.jsonl` by hand. Use `checkpoint` so the git snapshot and history stay consistent.
- Run `validate` before a long handoff if the state looks wrong.
