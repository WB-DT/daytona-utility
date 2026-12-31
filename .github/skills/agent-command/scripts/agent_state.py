#!/usr/bin/env python3
"""Run state and handoff helper for the agent-command workflow.

Stdlib only. Works on Windows, Linux and macOS.
Run from the repo root or any subdirectory. The repo root is found with git,
then AGENT_COMMAND_ROOT, then the script location.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

SCHEMA_VERSION = 1
RUNS_DIR = ".agent-runs"
RUN_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$")

STAGES = ["intake", "recon", "plan", "execute", "verify", "fix", "close", "retro"]
STAGE_ROLE = {
    "intake": "lead",
    "recon": "scout",
    "plan": "lead",
    "execute": "builder",
    "verify": "qa",
    "fix": "builder",
    "close": "release",
    "retro": "lead",
}
STAGE_TIER = {
    "intake": "deep",
    "recon": "light",
    "plan": "deep",
    "execute": "standard",
    "verify": "deep",
    "fix": "standard",
    "close": "standard",
    "retro": "light",
}
STAGE_STATUSES = ["pending", "in_progress", "passed", "failed", "skipped", "blocked"]
ROLES = ["lead", "scout", "builder", "data", "qa", "guard", "release"]
TIERS = ["light", "standard", "deep", "unknown"]
RUN_STATUSES = ["active", "awaiting-model-switch", "blocked", "done"]

PARAM_DEFAULTS: Dict[str, Any] = {
    "scope": "",
    "done_when": "",
    "constraints": [],
    "writes_allowed": True,
    "commit_allowed": False,
    "push_allowed": False,
    "publish_allowed": False,
    "notify_allowed": False,
    "model_prompt": True,
    "model_lock": False,
}
BOOL_PARAMS = {
    "writes_allowed",
    "commit_allowed",
    "push_allowed",
    "publish_allowed",
    "notify_allowed",
    "model_prompt",
    "model_lock",
}
CHECK_STATUS = {
    "pass": "pass",
    "passed": "pass",
    "ok": "pass",
    "fail": "fail",
    "failed": "fail",
    "skip": "skip",
    "skipped": "skip",
}
TRUE_WORDS = {"true", "yes", "1", "on"}
FALSE_WORDS = {"false", "no", "0", "off"}


class StateError(Exception):
    """A user-facing error with a clear message."""


def fail(message: str) -> None:
    raise StateError(message)


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def write_text_lf(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def write_json(path: Path, data: Any) -> None:
    write_text_lf(path, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        fail(f"Missing file: {path}")
    except json.JSONDecodeError as exc:
        fail(f"Invalid JSON in {path}: {exc}")


def _git(args: List[str], cwd: Path) -> Optional[str]:
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(cwd),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
    except (OSError, ValueError):
        return None
    if proc.returncode != 0:
        return None
    return proc.stdout.strip()


def find_root(explicit: Optional[str] = None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    env_root = os.environ.get("AGENT_COMMAND_ROOT")
    if env_root:
        return Path(env_root).resolve()
    git_root = _git(["rev-parse", "--show-toplevel"], Path.cwd())
    if git_root:
        return Path(git_root).resolve()
    # .../<repo>/.github/skills/agent-command/scripts/agent_state.py
    # .../<repo>/.github/skills/agent-command/scripts/agent_state.py
    return Path(__file__).resolve().parents[4]


def runs_dir(root: Path) -> Path:
    return root / RUNS_DIR


def state_path(root: Path, run_id: str) -> Path:
    return runs_dir(root) / run_id / "state.json"


def history_path(root: Path, run_id: str) -> Path:
    return runs_dir(root) / run_id / "history.jsonl"


def handoff_path(root: Path, run_id: str) -> Path:
    return runs_dir(root) / run_id / "handoff.md"


def display_path(root: Path, path: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def list_run_ids(root: Path) -> List[str]:
    base = runs_dir(root)
    if not base.is_dir():
        return []
    found: List[Tuple[float, str]] = []
    for entry in base.iterdir():
        if entry.is_dir() and (entry / "state.json").is_file():
            found.append((entry.stat().st_mtime, entry.name))
    found.sort(reverse=True)
    return [name for _, name in found]


def resolve_run(root: Path, requested: Optional[str]) -> str:
    if requested and requested != "latest":
        if not RUN_RE.fullmatch(requested) or ".." in requested:
            fail(f"Invalid run id: {requested!r}")
        if not state_path(root, requested).is_file():
            fail(f"Run not found: {requested} (looked in {RUNS_DIR}/)")
        return requested
    ids = list_run_ids(root)
    if not ids:
        fail("No agent runs found. Start one with: agent_state.py init --goal \"...\" --slug ...")
    return ids[0]


def load_state(root: Path, run_id: str) -> Dict[str, Any]:
    state = read_json(state_path(root, run_id))
    if not isinstance(state, dict):
        fail(f"State file is not an object: {state_path(root, run_id)}")
    return state


def save_state(root: Path, run_id: str, state: Dict[str, Any]) -> None:
    write_json(state_path(root, run_id), state)


def default_plan() -> List[Dict[str, str]]:
    return [
        {
            "id": stage,
            "role": STAGE_ROLE[stage],
            "tier": STAGE_TIER[stage],
            "status": "pending",
            "note": "",
        }
        for stage in STAGES
    ]


def default_params() -> Dict[str, Any]:
    return {
        "scope": "",
        "done_when": "",
        "constraints": [],
        "writes_allowed": True,
        "commit_allowed": False,
        "push_allowed": False,
        "publish_allowed": False,
        "notify_allowed": False,
        "model_prompt": True,
        "model_lock": False,
    }


def make_slug(value: str, limit: int = 40) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    slug = slug[:limit].strip("-")
    return slug or "run"


def unique_run_id(root: Path, slug: str) -> str:
    base = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S") + "-" + slug
    candidate = base
    counter = 2
    while (runs_dir(root) / candidate).exists():
        candidate = f"{base}-{counter}"
        counter += 1
    return candidate


def sanitize_remote(url: str) -> str:
    return re.sub(r"(https?://)[^/@]+@", r"\1", url)


def git_snapshot(root: Path, base_branch: Optional[str] = None) -> Dict[str, Any]:
    worktree = root.resolve().as_posix()
    branch = _git(["symbolic-ref", "--short", "-q", "HEAD"], root) or ""
    head = _git(["rev-parse", "--short", "HEAD"], root) or ""
    if not head:
        return {
            "available": False,
            "branch": "",
            "base_branch": base_branch or "",
            "head": "",
            "remote": "",
            "remote_url": "",
            "dirty_count": 0,
            "dirty_files": [],
            "worktree": worktree,
            "checked_at": utc_now(),
        }
    remote_url = sanitize_remote(_git(["remote", "get-url", "origin"], root) or "")
    status_text = _git(["status", "--porcelain=v1"], root) or ""
    dirty = [line for line in status_text.splitlines() if line.strip()]
    return {
        "available": True,
        "branch": branch or "HEAD",
        "base_branch": base_branch or branch or "",
        "head": head,
        "remote": "origin" if remote_url else "",
        "remote_url": remote_url,
        "dirty_count": len(dirty),
        "dirty_files": dirty[:60],
        "worktree": worktree,
        "checked_at": utc_now(),
    }


def refresh_repo(root: Path, state: Dict[str, Any]) -> None:
    old = state.get("repo") or {}
    state["repo"] = git_snapshot(root, base_branch=old.get("base_branch") or None)


def git_fields(state: Dict[str, Any]) -> Dict[str, Any]:
    repo = state.get("repo") or {}
    return {
        "branch": repo.get("branch", ""),
        "head": repo.get("head", ""),
        "dirty_count": repo.get("dirty_count", 0),
    }


def append_history(root: Path, run_id: str, event: Dict[str, Any]) -> None:
    path = history_path(root, run_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps(event, ensure_ascii=False) + "\n")


def read_history(root: Path, run_id: str) -> List[Dict[str, Any]]:
    path = history_path(root, run_id)
    events: List[Dict[str, Any]] = []
    if not path.is_file():
        return events
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict):
            events.append(item)
    return events


def parse_param(text: str) -> Tuple[str, Any]:
    if "=" not in text:
        fail(f"Parameter must be key=value: {text!r}")
    key, raw = text.split("=", 1)
    key = key.strip()
    if key not in PARAM_DEFAULTS:
        allowed = ", ".join(sorted(PARAM_DEFAULTS))
        fail(f"Unknown parameter {key!r}. Allowed: {allowed}")
    if key == "constraints":
        fail("Use --constraint \"...\" for constraints (repeatable), not --param.")
    if key in BOOL_PARAMS:
        low = raw.strip().lower()
        if low in TRUE_WORDS:
            return key, True
        if low in FALSE_WORDS:
            return key, False
        fail(f"Parameter {key} needs true/false, yes/no, on/off or 1/0. Got {raw!r}")
    return key, raw.strip()


def apply_params(state: Dict[str, Any], items: Optional[List[str]]) -> None:
    for item in items or []:
        key, value = parse_param(item)
        state["parameters"][key] = value


def add_constraints(state: Dict[str, Any], items: Optional[List[str]]) -> None:
    for text in items or []:
        text = text.strip()
        if text and text not in state["parameters"]["constraints"]:
            state["parameters"]["constraints"].append(text)


def parse_check(text: str) -> Dict[str, str]:
    if "=" not in text:
        fail(f"Check must be NAME=pass|fail|skip[:note]: {text!r}")
    name, rest = text.split("=", 1)
    name = name.strip()
    if not name:
        fail(f"Check needs a name: {text!r}")
    status_raw, _, note = rest.partition(":")
    status_raw = status_raw.strip().lower()
    if status_raw not in CHECK_STATUS:
        fail(f"Check status must be pass, fail or skip: {text!r}")
    return {
        "name": name,
        "status": CHECK_STATUS[status_raw],
        "note": note.strip(),
        "at": utc_now(),
    }


def plan_marker(status: str) -> str:
    return {
        "pending": "[ ]",
        "in_progress": "[~]",
        "passed": "[x]",
        "failed": "[!]",
        "blocked": "[!]",
        "skipped": "[-]",
    }.get(status, "[?]")


def yes_no(value: Any) -> str:
    return "yes" if bool(value) else "no"


def render_brief(
    state: Dict[str, Any],
    root: Path,
    history: List[Dict[str, Any]],
    drift: Optional[List[str]] = None,
) -> str:
    lines: List[str] = []
    run_id = state.get("run_id", "?")
    lines.append(f"# Agent run {run_id}")
    lines.append("")
    lines.append(f"- Goal: {state.get('goal', '')}")
    lines.append(f"- Status: {state.get('status', '?')} | stage: {state.get('stage', '?')} ({state.get('stage_status', '?')})")
    lines.append(f"- Current role: {state.get('current_role', '?')}")
    lines.append(f"- Project type: {state.get('project_type', 'auto')}")
    lines.append(f"- Next action: {state.get('next_action', '')}")
    lines.append(f"- Updated: {state.get('updated_at', '')}")
    lines.append("")

    params = state.get("parameters") or {}
    lines.append("## Parameters")
    lines.append(f"- Scope: {params.get('scope', '') or '(not set)'}")
    lines.append(f"- Done when: {params.get('done_when', '') or '(not set)'}")
    constraints = params.get("constraints") or []
    lines.append(f"- Constraints: {'; '.join(constraints) if constraints else '(none)'}")
    lines.append(
        "- Permissions: "
        f"writes={yes_no(params.get('writes_allowed'))}, "
        f"commit={yes_no(params.get('commit_allowed'))}, "
        f"push={yes_no(params.get('push_allowed'))}, "
        f"publish/deploy={yes_no(params.get('publish_allowed'))}, "
        f"notify/email={yes_no(params.get('notify_allowed'))}"
    )
    lines.append(
        f"- Model prompts: {yes_no(params.get('model_prompt'))} | model lock: {yes_no(params.get('model_lock'))}"
    )
    lines.append("")

    model = state.get("model") or {}
    lines.append("## Model")
    lines.append(f"- Current tier: {model.get('current_tier', 'unknown')}")
    lines.append(f"- Preferred tier: {model.get('preferred_tier', 'unknown')}")
    pending = model.get("pending_switch")
    if pending:
        lines.append(
            f"- Pending switch: {pending.get('from_tier', '?')} -> {pending.get('to_tier', '?')} "
            f"({pending.get('reason', '')})"
        )
        if pending.get("next_stage"):
            lines.append(f"- Next stage after switch: {pending.get('next_stage')}")
    else:
        lines.append("- Pending switch: none")
    lines.append("")

    repo = state.get("repo") or {}
    lines.append("## Repository")
    if repo.get("available"):
        lines.append(f"- Worktree: {repo.get('worktree', '')}")
        lines.append(
            f"- Branch: {repo.get('branch', '')} (base: {repo.get('base_branch', '')}) | "
            f"HEAD: {repo.get('head', '')}"
        )
        remote_url = repo.get("remote_url") or ""
        lines.append(f"- Remote: {repo.get('remote', '') or '(none)'} {remote_url}".rstrip())
        dirty_files = repo.get("dirty_files") or []
        lines.append(f"- Dirty files at last checkpoint: {repo.get('dirty_count', 0)}")
        for item in dirty_files[:10]:
            lines.append(f"  - {item}")
        if len(dirty_files) > 10:
            lines.append(f"  - ... {len(dirty_files) - 10} more")
    else:
        lines.append("- Git: not available at last checkpoint")
    lines.append("")

    lines.append("## Plan")
    plan = state.get("plan") or []
    if not plan:
        lines.append("- (no plan)")
    for item in plan:
        note = item.get("note") or ""
        suffix = f" - {note}" if note else ""
        lines.append(
            f"- {plan_marker(item.get('status', 'pending'))} {item.get('id', '?')} "
            f"({item.get('role', '?')}, {item.get('tier', '?')}){suffix}"
        )
    lines.append("")

    checks = state.get("checks") or []
    lines.append("## Checks")
    if not checks:
        lines.append("- (none recorded)")
    else:
        latest: Dict[str, Dict[str, Any]] = {}
        for check in checks:
            latest[check.get("name", "?")] = check
        for check in latest.values():
            note = check.get("note") or ""
            suffix = f" - {note}" if note else ""
            lines.append(f"- {check.get('name', '?')}: {check.get('status', '?')} ({check.get('at', '')}){suffix}")
    lines.append("")

    lines.append("## Artifacts")
    artifacts = state.get("artifacts") or []
    if not artifacts:
        lines.append("- (none)")
    for item in artifacts:
        lines.append(f"- {item}")
    lines.append("")

    lines.append("## Risks and open items")
    risks = state.get("risks") or []
    if not risks:
        lines.append("- (none)")
    for item in risks:
        lines.append(f"- {item}")
    lines.append("")

    lines.append("## Resume check")
    if drift is None:
        lines.append("- Not checked yet. Run `resume` to compare this state with the live worktree.")
    elif not drift:
        lines.append("- No git drift since the last checkpoint.")
    else:
        for item in drift:
            lines.append(f"- {item}")
        lines.append("- Review `git status`, `git diff` and `git log` before editing.")
        lines.append("- Re-run the smallest check for the last changed area after a model, chat or branch move.")
    lines.append("")

    lines.append("## Recent history")
    recent = history[-8:]
    if not recent:
        lines.append("- (none)")
    for event in recent:
        git = event.get("git") or {}
        bits = [
            str(event.get("at", "")),
            str(event.get("event", "")),
            f"stage={event.get('stage', '')}",
            f"role={event.get('role', '')}",
            f"tier={event.get('tier', '')}",
        ]
        if git:
            bits.append(f"branch={git.get('branch', '')}")
            bits.append(f"head={git.get('head', '')}")
            bits.append(f"dirty={git.get('dirty_count', 0)}")
        line = " | ".join(bits)
        note = event.get("note") or ""
        if note:
            line += f" | {note}"
        lines.append(f"- {line}")
    lines.append("")

    lines.append("## Resume prompt")
    lines.append(f'- Freebuff: `agent command resume {run_id}`')
    lines.append(f'- Copilot: select `Agent Command`, then `agent command resume {run_id}`')
    lines.append("- On resume: read drift, verify the last changed area, record `--tier` and `--event resume`, then continue.")
    lines.append("- Do not commit, push, deploy, publish or send messages unless the permissions above allow it.")
    lines.append("")
    return "\n".join(lines)


def write_handoff(root: Path, run_id: str, state: Dict[str, Any]) -> Path:
    history = read_history(root, run_id)
    path = handoff_path(root, run_id)
    write_text_lf(path, render_brief(state, root, history))
    return path


def print_brief(root: Path, run_id: str, state: Dict[str, Any], drift: Optional[List[str]] = None) -> None:
    history = read_history(root, run_id)
    print(render_brief(state, root, history, drift=drift))


def compute_drift(state: Dict[str, Any], live: Dict[str, Any]) -> List[str]:
    saved = state.get("repo") or {}
    drift: List[str] = []
    if not saved.get("available") and not live.get("available"):
        return ["Git was not available at the checkpoint or now."]
    if bool(saved.get("available")) != bool(live.get("available")):
        drift.append(
            f"Git availability changed: saved={saved.get('available')} now={live.get('available')}."
        )
        return drift
    if saved.get("branch") != live.get("branch"):
        drift.append(f"Branch changed: saved {saved.get('branch')!r} -> now {live.get('branch')!r}.")
    if saved.get("head") != live.get("head"):
        drift.append(f"HEAD changed: saved {saved.get('head')!r} -> now {live.get('head')!r} (review git log/diff).")
    if saved.get("worktree") != live.get("worktree"):
        drift.append(f"Worktree path changed: saved {saved.get('worktree')!r} -> now {live.get('worktree')!r}.")
    saved_dirty = set(saved.get("dirty_files") or [])
    live_dirty = set(live.get("dirty_files") or [])
    added = sorted(live_dirty - saved_dirty)
    removed = sorted(saved_dirty - live_dirty)
    if added or removed or saved.get("dirty_count", 0) != live.get("dirty_count", 0):
        drift.append(
            f"Working tree changed since checkpoint: {len(added)} new/changed, {len(removed)} cleared "
            f"(dirty count saved={saved.get('dirty_count', 0)}, now={live.get('dirty_count', 0)})."
        )
        for item in added[:5]:
            drift.append(f"  new/changed: {item}")
        if len(added) > 5:
            drift.append(f"  ... {len(added) - 5} more new/changed")
        for item in removed[:5]:
            drift.append(f"  cleared: {item}")
        if len(removed) > 5:
            drift.append(f"  ... {len(removed) - 5} more cleared")
    return drift


def cmd_init(args: argparse.Namespace, root: Path) -> int:
    goal = (args.goal or "").strip()
    if not goal:
        fail("A goal is required: --goal \"...\"")
    slug = make_slug(args.slug or goal)
    run_id = unique_run_id(root, slug)
    run_path = runs_dir(root) / run_id
    run_path.mkdir(parents=True, exist_ok=False)

    now = utc_now()
    params = default_params()
    state: Dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "run_id": run_id,
        "created_at": now,
        "updated_at": now,
        "goal": goal,
        "project_type": args.project_type or "auto",
        "status": "active",
        "stage": "intake",
        "stage_status": "in_progress",
        "current_role": "lead",
        "next_action": "Run recon and route the work to the needed roles.",
        "parameters": params,
        "model": {
            "current_tier": args.tier or "unknown",
            "preferred_tier": args.tier or "unknown",
            "overrides": [],
        },
        "repo": {},
        "plan": default_plan(),
        "checks": [],
        "artifacts": [],
        "risks": [],
    }
    state["plan"][0]["status"] = "in_progress"
    state["plan"][0]["note"] = "Goal captured."

    apply_params(state, args.param)
    add_constraints(state, args.constraint)
    if args.scope:
        state["parameters"]["scope"] = args.scope.strip()
    if args.done_when:
        state["parameters"]["done_when"] = args.done_when.strip()

    state["repo"] = git_snapshot(root, base_branch=args.base_branch or None)
    save_state(root, run_id, state)
    append_history(
        root,
        run_id,
        {
            "at": now,
            "event": "run_started",
            "stage": "intake",
            "role": "lead",
            "tier": state["model"]["current_tier"],
            "note": goal,
            "git": git_fields(state),
        },
    )
    handoff = write_handoff(root, run_id, state)
    print_brief(root, run_id, state)
    print(f"State saved: {display_path(root, handoff)}")
    return 0


def cmd_checkpoint(args: argparse.Namespace, root: Path) -> int:
    run_id = resolve_run(root, args.run)
    state = load_state(root, run_id)
    now = utc_now()
    stage = args.stage or state.get("stage")
    if stage not in STAGES:
        fail(f"Unknown stage: {stage!r}. Allowed: {', '.join(STAGES)}")
    plan = state.setdefault("plan", default_plan())
    plan_entry = next((item for item in plan if item.get("id") == stage), None)
    if plan_entry is None:
        fail(f"Stage {stage!r} is missing from the plan.")

    if args.status == "skipped" and not (args.note or "").strip():
        fail("Skipped stages need a reason: pass --note \"...\".")
    if args.status and args.status not in STAGE_STATUSES:
        fail(f"Unknown stage status: {args.status!r}. Allowed: {', '.join(STAGE_STATUSES)}")
    if args.role and args.role not in ROLES:
        fail(f"Unknown role: {args.role!r}. Allowed: {', '.join(ROLES)}")
    if args.tier and args.tier not in TIERS:
        fail(f"Unknown tier: {args.tier!r}. Allowed: {', '.join(TIERS)}")

    apply_params(state, args.param)
    add_constraints(state, args.constraint)

    if args.role:
        state["current_role"] = args.role

    resolved_switch: Optional[Dict[str, Any]] = None
    if args.tier:
        pending = (state.get("model") or {}).get("pending_switch")
        if pending:
            resolved_switch = pending
            state["model"].pop("pending_switch", None)
        state["model"]["current_tier"] = args.tier
        if not state["model"].get("preferred_tier") or state["model"].get("preferred_tier") == "unknown":
            state["model"]["preferred_tier"] = args.tier

    if args.stage is not None or args.status is not None:
        if args.status is not None:
            plan_entry["status"] = args.status
            state["stage_status"] = args.status
        if args.note:
            plan_entry["note"] = args.note.strip()
    elif args.note and args.event != "model_switch_override":
        # An event-only checkpoint never changes the stage status.
        pass

    if args.stage is not None:
        state["stage"] = stage
        if args.status is None:
            state["stage_status"] = plan_entry.get("status", "pending")
    if args.next is not None:
        state["next_action"] = args.next.strip()

    for check_text in args.check or []:
        state.setdefault("checks", []).append(parse_check(check_text))
    for artifact in args.artifact or []:
        artifact = artifact.strip()
        if artifact and artifact not in state.setdefault("artifacts", []):
            state["artifacts"].append(artifact)
    for risk in args.risk or []:
        risk = risk.strip()
        if risk and risk not in state.setdefault("risks", []):
            state["risks"].append(risk)

    if state.get("stage_status") == "blocked" or args.status == "blocked":
        state["status"] = "blocked"
    elif state.get("stage") == "retro" and state.get("stage_status") == "passed":
        state["status"] = "done"
    else:
        state["status"] = "active"

    state["updated_at"] = now
    refresh_repo(root, state)
    save_state(root, run_id, state)

    event: Dict[str, Any] = {
        "at": now,
        "event": args.event,
        "stage": state.get("stage", ""),
        "role": state.get("current_role", ""),
        "tier": state["model"]["current_tier"],
        "note": (args.note or "").strip(),
        "git": git_fields(state),
    }
    if resolved_switch:
        event["resolved_switch"] = resolved_switch
    append_history(root, run_id, event)

    handoff = write_handoff(root, run_id, state)
    print_brief(root, run_id, state)
    print(f"State saved: {display_path(root, handoff)}")
    return 0


def cmd_switch_prompt(args: argparse.Namespace, root: Path) -> int:
    run_id = resolve_run(root, args.run)
    state = load_state(root, run_id)
    if args.to_tier not in ("light", "standard", "deep"):
        fail("--to-tier must be light, standard or deep.")
    if not (args.reason or "").strip():
        fail("--reason is required for a model switch prompt.")
    params = state.get("parameters") or {}
    if params.get("model_lock"):
        fail("model_lock is on. Clear it with --param model_lock=false only after the user asks.")
    if not params.get("model_prompt", True):
        fail("model_prompt is off. The user disabled model switch prompts for this run.")
    current = (state.get("model") or {}).get("current_tier", "unknown")
    if current == args.to_tier:
        print(f"No prompt needed: current tier is already {current}.")
        return 0
    stage = args.next_stage or state.get("stage", "")
    if stage not in STAGES:
        fail(f"Unknown --next-stage: {stage!r}")
    if args.next_action:
        next_action = args.next_action.strip()
    elif args.next_stage:
        next_action = f"Switch to {args.to_tier} tier, then resume at stage {args.next_stage}."
    else:
        next_action = f"Switch to {args.to_tier} tier, then resume at stage {state.get('stage', '')}."

    now = utc_now()
    refresh_repo(root, state)
    pending = {
        "from_tier": current,
        "to_tier": args.to_tier,
        "reason": args.reason.strip(),
        "stage": state.get("stage", ""),
        "stage_status": state.get("stage_status", ""),
        "next_stage": args.next_stage or "",
        "at": now,
    }
    state.setdefault("model", {})["preferred_tier"] = args.to_tier
    state["model"]["pending_switch"] = pending
    state["status"] = "awaiting-model-switch"
    state["next_action"] = next_action
    state["updated_at"] = now
    save_state(root, run_id, state)

    append_history(
        root,
        run_id,
        {
            "at": now,
            "event": "model_switch_requested",
            "stage": state.get("stage", ""),
            "role": state.get("current_role", ""),
            "tier": current,
            "note": args.reason.strip(),
            "git": git_fields(state),
            "pending_switch": pending,
        },
    )
    handoff = write_handoff(root, run_id, state)
    repo = state.get("repo") or {}
    print("MODEL SWITCH SUGGESTED")
    print(f"Run: {run_id}")
    print(f"From: {current} -> To: {args.to_tier}")
    print(f"Why: {args.reason.strip()}")
    print(f"Checkpoint: stage={state.get('stage')} ({state.get('stage_status')}), "
          f"branch={repo.get('branch', '?')}, HEAD={repo.get('head', '?')}, "
          f"dirty={repo.get('dirty_count', 0)}")
    print(f"Saved: {display_path(root, handoff)}")
    print(f"Next: {next_action}")
    print(f'Resume prompt: agent command resume {run_id}')
    print('If you stay on this model, reply "continue" and I will log the override.')
    return 0


def cmd_resume(args: argparse.Namespace, root: Path) -> int:
    run_id = resolve_run(root, args.run)
    state = load_state(root, run_id)
    live = git_snapshot(root, base_branch=(state.get("repo") or {}).get("base_branch") or None)
    drift = compute_drift(state, live)
    if args.json:
        payload = {"state": state, "live_repo": live, "drift": drift}
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0
    print_brief(root, run_id, state, drift=drift)
    return 0


def cmd_list(args: argparse.Namespace, root: Path) -> int:
    ids = list_run_ids(root)
    if not ids:
        print("No agent runs.")
        return 0
    for run_id in ids:
        try:
            state = load_state(root, run_id)
        except StateError:
            print(f"{run_id}\t(unreadable state)")
            continue
        goal = str(state.get("goal", ""))
        if len(goal) > 70:
            goal = goal[:67] + "..."
        print(
            f"{run_id}\t{state.get('status', '?')}\t{state.get('stage', '?')}"
            f"({state.get('stage_status', '?')})\t{state.get('updated_at', '')}\t{goal}"
        )
    return 0


def cmd_validate(args: argparse.Namespace, root: Path) -> int:
    run_id = resolve_run(root, args.run)
    problems: List[str] = []
    try:
        state = load_state(root, run_id)
    except StateError as exc:
        print(f"FAIL {exc}")
        return 1

    required = [
        "schema_version", "run_id", "created_at", "updated_at", "goal", "project_type",
        "status", "stage", "stage_status", "current_role", "next_action", "parameters",
        "model", "repo", "plan", "checks", "artifacts", "risks",
    ]
    for key in required:
        if key not in state:
            problems.append(f"missing key: {key}")
    if state.get("schema_version") != SCHEMA_VERSION:
        problems.append(f"schema_version is {state.get('schema_version')!r}, expected {SCHEMA_VERSION}")
    if state.get("run_id") != run_id:
        problems.append(f"run_id {state.get('run_id')!r} does not match folder {run_id!r}")
    if state.get("status") not in RUN_STATUSES:
        problems.append(f"bad status: {state.get('status')!r}")
    if state.get("stage") not in STAGES:
        problems.append(f"bad stage: {state.get('stage')!r}")
    if state.get("stage_status") not in STAGE_STATUSES:
        problems.append(f"bad stage_status: {state.get('stage_status')!r}")
    if state.get("current_role") not in ROLES:
        problems.append(f"bad current_role: {state.get('current_role')!r}")
    if not str(state.get("goal", "")).strip():
        problems.append("goal is empty")

    params = state.get("parameters")
    if isinstance(params, dict):
        for key, default in PARAM_DEFAULTS.items():
            if key not in params:
                problems.append(f"missing parameter: {key}")
            elif isinstance(default, bool) and not isinstance(params[key], bool):
                problems.append(f"parameter {key} is not a boolean")
            elif isinstance(default, list) and not isinstance(params[key], list):
                problems.append(f"parameter {key} is not a list")
    else:
        problems.append("parameters is not an object")

    model = state.get("model")
    if isinstance(model, dict):
        if model.get("current_tier") not in TIERS:
            problems.append(f"bad current_tier: {model.get('current_tier')!r}")
        if model.get("preferred_tier") not in TIERS:
            problems.append(f"bad preferred_tier: {model.get('preferred_tier')!r}")
        pending = model.get("pending_switch")
        if pending is not None:
            if not isinstance(pending, dict):
                problems.append("pending_switch is not an object")
            else:
                for key in ("from_tier", "to_tier", "reason"):
                    if not pending.get(key):
                        problems.append(f"pending_switch missing {key}")
    else:
        problems.append("model is not an object")

    plan = state.get("plan")
    if isinstance(plan, list):
        plan_ids = [item.get("id") for item in plan if isinstance(item, dict)]
        if plan_ids != STAGES:
            problems.append(f"plan stages are {plan_ids!r}, expected {STAGES!r}")
        for item in plan:
            if not isinstance(item, dict):
                problems.append("plan item is not an object")
                continue
            if item.get("status") not in STAGE_STATUSES:
                problems.append(f"plan {item.get('id')} has bad status {item.get('status')!r}")
            if item.get("role") not in ROLES:
                problems.append(f"plan {item.get('id')} has bad role {item.get('role')!r}")
            if item.get("tier") not in TIERS:
                problems.append(f"plan {item.get('id')} has bad tier {item.get('tier')!r}")
            if item.get("status") == "skipped" and not str(item.get("note", "")).strip():
                problems.append(f"plan {item.get('id')} is skipped without a reason")
    else:
        problems.append("plan is not a list")

    checks = state.get("checks")
    if isinstance(checks, list):
        for check in checks:
            if not isinstance(check, dict):
                problems.append("check is not an object")
                continue
            if check.get("status") not in ("pass", "fail", "skip"):
                problems.append(f"check {check.get('name')!r} has bad status {check.get('status')!r}")
    else:
        problems.append("checks is not a list")

    hpath = history_path(root, run_id)
    if not hpath.is_file():
        problems.append("history.jsonl is missing")
    else:
        for number, line in enumerate(hpath.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            try:
                event = json.loads(line)
            except json.JSONDecodeError as exc:
                problems.append(f"history line {number}: invalid JSON: {exc}")
                continue
            if not isinstance(event, dict) or not event.get("event") or not event.get("at"):
                problems.append(f"history line {number}: missing event or at")
    if not handoff_path(root, run_id).is_file():
        problems.append("handoff.md is missing")

    if problems:
        for problem in problems:
            print(f"FAIL {problem}")
        print(f"{len(problems)} problem(s) in {run_id}")
        return 1
    print(f"OK {run_id} (schema v{SCHEMA_VERSION}, stage={state.get('stage')}, status={state.get('status')})")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run state and handoff helper for the agent-command workflow.",
    )
    parser.add_argument("--root", help="Repository root. Default: git root, AGENT_COMMAND_ROOT, or script location.")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("init", help="Start a new run.")
    p.add_argument("--goal", required=True, help="Goal in one or two sentences.")
    p.add_argument("--slug", help="Short run label. Default: made from the goal.")
    p.add_argument("--project-type", default="auto",
                   help="auto, html-app, powerbi, docs, mixed, unknown, ...")
    p.add_argument("--tier", choices=TIERS, default=None, help="Current model tier, if known.")
    p.add_argument("--base-branch", default=None, help="Base branch. Default: current branch.")
    p.add_argument("--scope", default=None, help="Scope statement.")
    p.add_argument("--done-when", default=None, help="Done rule.")
    p.add_argument("--constraint", action="append", default=None, help="Constraint. Repeatable.")
    p.add_argument("--param", action="append", default=None, help="Parameter key=value. Repeatable.")
    p.set_defaults(func=cmd_init)

    p = sub.add_parser("checkpoint", help="Save progress, checks, git state and a handoff.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.add_argument("--stage", choices=STAGES, default=None, help="Stage to update. Default: current stage.")
    p.add_argument("--status", choices=STAGE_STATUSES, default=None, help="Stage status.")
    p.add_argument("--note", default="", help="Short note for the stage and history.")
    p.add_argument("--next", default=None, help="Next action.")
    p.add_argument("--role", choices=ROLES, default=None, help="Role doing the work.")
    p.add_argument("--tier", choices=TIERS, default=None, help="Model tier actually in use.")
    p.add_argument("--check", action="append", default=None, help="NAME=pass|fail|skip[:note]. Repeatable.")
    p.add_argument("--artifact", action="append", default=None, help="Artifact path. Repeatable.")
    p.add_argument("--risk", action="append", default=None, help="Risk or open item. Repeatable.")
    p.add_argument("--constraint", action="append", default=None, help="Add a constraint. Repeatable.")
    p.add_argument("--param", action="append", default=None, help="Parameter key=value. Repeatable.")
    p.add_argument("--event", default="checkpoint", help="History event name. Default: checkpoint.")
    p.set_defaults(func=cmd_checkpoint)

    p = sub.add_parser("switch-prompt", help="Save a clean handoff and suggest a model tier switch.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.add_argument("--to-tier", required=True, help="light, standard or deep.")
    p.add_argument("--reason", required=True, help="Why the next work fits a different tier.")
    p.add_argument("--next-stage", choices=STAGES, default=None, help="Stage to resume at after the switch.")
    p.add_argument("--next-action", default=None, help="Next action after the switch.")
    p.set_defaults(func=cmd_switch_prompt)

    p = sub.add_parser("resume", help="Print the resume brief and compare saved git state with the live worktree.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.add_argument("--json", action="store_true", help="Print JSON instead of Markdown.")
    p.set_defaults(func=cmd_resume)

    p = sub.add_parser("status", help="Alias for resume.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.add_argument("--json", action="store_true", help="Print JSON instead of Markdown.")
    p.set_defaults(func=cmd_resume)

    p = sub.add_parser("brief", help="Alias for resume.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.add_argument("--json", action="store_true", help="Print JSON instead of Markdown.")
    p.set_defaults(func=cmd_resume)

    p = sub.add_parser("list", help="List runs, newest first.")
    p.set_defaults(func=cmd_list)

    p = sub.add_parser("validate", help="Check the run state, plan and history.")
    p.add_argument("--run", default=None, help="Run id or latest. Default: latest.")
    p.set_defaults(func=cmd_validate)

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass
    parser = build_parser()
    args = parser.parse_args(argv)
    root = find_root(args.root)
    try:
        return int(args.func(args, root))
    except StateError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
