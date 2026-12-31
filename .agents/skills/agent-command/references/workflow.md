# Workflow and model policy

## Stages

| Stage | Purpose | Default role | Default tier | Exit gate |
| --- | --- | --- | --- | --- |
| `intake` | Goal, scope, done rule, permissions, project type | Lead | deep | Blocking questions answered; write limits set |
| `recon` | Facts from files, memory, git, skills and prior runs | Scout | light | Short fact sheet; capability gaps listed |
| `plan` | Roles, skills, checks, stage tiers, risks | Lead | deep | Plan saved; checks and gates named |
| `execute` | Smallest change that meets the plan | Builder or Data | standard | Build or syntax check passes, or failure recorded |
| `verify` | Independent tests, review, security/perf/a11y if needed | QA or Guard | deep | Findings ranked; failed checks named |
| `fix` | Fix in-scope findings and retest only those checks | Builder or Data | standard | No in-scope open finding, or user decision logged |
| `close` | Docs, artifacts, final report, memory and TODO updates | Release or Lead | standard/light | Report complete; no unapproved write, push or publish |
| `retro` | Lessons, skipped stages, missing agents, next follow-ups | Lead | light | History closed; run status `done` |

Small tasks may merge stages. A skipped stage needs a reason in the checkpoint. `fix` is often skipped when verification finds nothing.

## Model policy

Freebuff owns the model choice. The agent does not switch models by itself. It recommends a tier at a clean boundary and waits for the user.

### Tiers

- **Light**: repo lookup, file inventory, summaries, docs and changelog edits, path lists, mechanical renames, reading test output, status updates, simple checklists.
- **Standard**: normal app or report implementation, test fixes, routine refactors, docs pages that need code understanding, moderate bug fixes.
- **Deep**: ambiguous requirements, architecture, data model and DAX design, security and threat review, hard regressions, release gate decisions, conflict resolution.

Pick the lowest tier that can finish the next work package without a handoff back. Do not downgrade work that needs cross-file reasoning or a security decision.

### When to prompt

Prompt when all of these are true:

1. The current work is at a clean checkpoint.
2. The next stage or work package fits a different tier.
3. The expected cost or speed gain is real (usually deep to light or standard; also light to deep before a deep gate).
4. `model_prompt` is true and `model_lock` is false.

Do not prompt:

- Mid-edit, with a failing check, or before an unresolved blocker.
- For a tiny follow-up inside the same stage.
- On every tool call or every stage when the tier did not change.
- When the user said to stay on the current model. Log the override instead.

### Switch steps

1. Finish the current work package. Run the smallest check.
2. Save the checkpoint. Use `--status passed` for the completed stage, or `--status skipped --note "<reason>"` if it does not apply. Do not leave the stage `in_progress` when you can close it.
3. Run:

   ```bash
   uv run --no-project python -I .agents/skills/agent-command/scripts/agent_state.py switch-prompt \
     --run <run-id> --to-tier light \
     --reason "Remaining work is docs formatting and file paths" \
     --next-stage close
   ```

4. Show the printed block to the user. Stop and wait.
5. If the user switches model:
   - In the new chat or model, run `agent command resume <run-id>`.
   - Read the resume brief, check git drift, and rerun the smallest check for the last changed area.
   - Run `checkpoint --run <run-id> --tier <actual> --event resume --note "resumed after model switch"`.
   - Continue from the next stage.
6. If the user says "continue" or "stay":
   - Run `checkpoint --run <run-id> --event model_switch_override --note "User chose to stay on <tier>"`.
   - Continue on the current model.

If the user asks to stop prompting for this run:

```bash
... checkpoint --run <run-id> --param model_prompt=false --event model_prompt_changed --note "User disabled prompts"
```

Do not turn prompts back on unless the user asks.

### After a switch or chat move

Treat the handoff as the source of truth, not memory. Check:

- Branch, HEAD and dirty files against the saved snapshot.
- The last checks and their results.
- Open risks and the exact next action.
- Whether the new model can read the files named in the handoff.

If a check fails after the switch, return to `fix` or `verify`. Do not edit on top of an unexplained regression.

## Loop limits

- Run at most 3 fix rounds unless the user sets a higher limit.
- Stop and ask the user when a round adds as many findings as it fixes, when the same finding fails twice, or when a finding needs a product decision.
- A failing test is a finding. Do not retry it away or weaken it.

## Final report

Give a short report with:

- What changed and the files touched.
- Checks run and their results.
- Risks and open items.
- What was not checked.
- Stage skips and their reasons.
- Next steps.

Update `TODO.md` and the `MEMORY.md` daily log when the repo rules require it.
