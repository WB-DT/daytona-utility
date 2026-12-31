#!/usr/bin/env python3
"""Repeatable tests for agent_state.py and the Copilot pack sync.

Run from the repo root:
  uv run --no-project python -I tests/test_agent_command.py

The lifecycle test runs in a temporary git repo. The sync test runs in a
temporary copy of the skill, pack, installed .github files and sync tool.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / ".agents" / "skills" / "agent-command" / "scripts" / "agent_state.py"
PACK_TOOL = ROOT / "tools" / "package_agent_command.py"
TEMP_COPIES = (
    ".agents/skills/agent-command",
    "agent-packs/copilot",
    ".github/skills/agent-command",
    ".github/agents",
    ".github/copilot-instructions.md",
    "tools/package_agent_command.py",
)


def run(cmd, cwd):
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def state_run(root, *args):
    return run([sys.executable, "-I", str(STATE), "--root", str(root), *args], root)


def git(cwd, *args):
    proc = run(
        [
            "git",
            "-c", "user.name=Test",
            "-c", "user.email=test@example.com",
            "-c", "commit.gpgsign=false",
            *args,
        ],
        cwd,
    )
    if proc.returncode != 0:
        raise AssertionError(f"git {' '.join(args)} failed: {proc.stdout}{proc.stderr}")
    return proc


class AgentCommandCase(unittest.TestCase):
    def ok(self, proc):
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        return proc


class AgentStateLifecycleTest(AgentCommandCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp(prefix="agent-command-lifecycle-"))
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        self.root = tmp
        self.runs = tmp / ".agent-runs"
        git(tmp, "init", "-q")
        (tmp / "notes.txt").write_text("base\n", encoding="utf-8")
        git(tmp, "add", "notes.txt")
        git(tmp, "commit", "-q", "-m", "base")

    def state_ok(self, *args):
        return self.ok(state_run(self.root, *args))

    def state_json(self, *args):
        return json.loads(self.state_ok(*args).stdout)

    def read_state(self, run_id):
        path = self.runs / run_id / "state.json"
        return json.loads(path.read_text(encoding="utf-8"))

    def test_lifecycle(self):
        root = self.root
        self.state_ok(
            "init",
            "--goal", "Run the repeatable lifecycle test",
            "--slug", "lifecycle",
            "--tier", "deep",
            "--constraint", "No push",
        )
        run_dirs = list(self.runs.iterdir())
        self.assertEqual(len(run_dirs), 1)
        run_dir = run_dirs[0]
        run_id = run_dir.name
        self.assertTrue(run_id.endswith("-lifecycle"), run_id)
        self.assertEqual(
            sorted(path.name for path in run_dir.iterdir()),
            ["handoff.md", "history.jsonl", "state.json"],
        )
        self.assertIn(f"OK {run_id}", self.state_ok("validate", "--run", run_id).stdout)

        # A skipped stage without a reason is refused and leaves state unchanged.
        state_path = run_dir / "state.json"
        before = state_path.read_text(encoding="utf-8")
        proc = state_run(root, "checkpoint", "--run", run_id, "--stage", "recon", "--status", "skipped")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("Skipped stages need a reason", proc.stderr)
        self.assertEqual(state_path.read_text(encoding="utf-8"), before)

        # Model switch prompt saves the run as waiting and refreshes the handoff.
        proc = self.state_ok(
            "switch-prompt",
            "--run", run_id,
            "--to-tier", "light",
            "--reason", "Recon fits the light tier",
            "--next-stage", "recon",
        )
        self.assertIn("MODEL SWITCH SUGGESTED", proc.stdout)
        state = self.read_state(run_id)
        self.assertEqual(state["status"], "awaiting-model-switch")
        self.assertEqual(state["model"]["pending_switch"]["to_tier"], "light")
        handoff = (run_dir / "handoff.md").read_text(encoding="utf-8")
        self.assertIn("Pending switch: deep -> light", handoff)

        # Clean resume has no drift; a new file shows as dirty drift.
        self.assertEqual(self.state_json("resume", "--run", run_id, "--json")["drift"], [])
        (root / "dirty.txt").write_text("new\n", encoding="utf-8")
        drift = "\n".join(self.state_json("resume", "--run", run_id, "--json")["drift"])
        self.assertIn("Working tree changed", drift)
        self.assertIn("dirty.txt", drift)

        # A new commit shows as HEAD drift on the status alias.
        git(root, "add", "dirty.txt")
        git(root, "commit", "-q", "-m", "dirty change")
        drift = "\n".join(self.state_json("status", "--run", run_id, "--json")["drift"])
        self.assertIn("HEAD changed", drift)

        # Resume checkpoint resolves the pending switch and records history.
        self.state_ok(
            "checkpoint",
            "--run", run_id,
            "--stage", "recon",
            "--status", "passed",
            "--tier", "standard",
            "--event", "resume",
            "--note", "Resumed after switch",
            "--check", "lifecycle=pass:state ok",
        )
        state = self.read_state(run_id)
        self.assertNotIn("pending_switch", state["model"])
        self.assertEqual(state["model"]["current_tier"], "standard")
        history = (run_dir / "history.jsonl").read_text(encoding="utf-8").splitlines()
        last = json.loads(history[-1])
        self.assertEqual(last["event"], "resume")
        self.assertEqual(last["resolved_switch"]["to_tier"], "light")

        # model_lock blocks a new switch prompt until it is cleared.
        self.state_ok("checkpoint", "--run", run_id, "--param", "model_lock=true", "--note", "Lock model")
        proc = state_run(root, "switch-prompt", "--run", run_id, "--to-tier", "light", "--reason", "Should be blocked")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("model_lock is on", proc.stderr)
        self.state_ok("checkpoint", "--run", run_id, "--param", "model_lock=false", "--note", "Unlock model")

        # Finish the remaining stages; fix is skipped with a reason.
        for stage in ("plan", "execute", "verify"):
            self.state_ok("checkpoint", "--run", run_id, "--stage", stage, "--status", "passed")
        self.state_ok(
            "checkpoint",
            "--run", run_id,
            "--stage", "fix",
            "--status", "skipped",
            "--note", "No defects found",
        )
        for stage in ("close", "retro"):
            self.state_ok("checkpoint", "--run", run_id, "--stage", stage, "--status", "passed")

        state = self.read_state(run_id)
        self.assertEqual(state["status"], "done")
        self.assertEqual(state["stage"], "retro")
        self.assertIn(f"OK {run_id}", self.state_ok("validate", "--run", run_id).stdout)
        self.assertIn(run_id, self.state_ok("list").stdout)


class CopilotPackSyncTest(AgentCommandCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp(prefix="agent-command-pack-"))
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        self.root = tmp
        ignore = shutil.ignore_patterns("__pycache__", "*.pyc")
        for rel_path in TEMP_COPIES:
            source = ROOT / rel_path
            target = tmp / rel_path
            target.parent.mkdir(parents=True, exist_ok=True)
            if source.is_dir():
                shutil.copytree(source, target, ignore=ignore)
            else:
                shutil.copy2(source, target)
        self.tool = tmp / "tools" / "package_agent_command.py"

    def tool_run(self, *args):
        return run([sys.executable, "-I", str(self.tool), *args], self.root)

    def tool_ok(self, *args):
        return self.ok(self.tool_run(*args))

    def test_sync_repairs_source_and_installed_drift(self):
        self.tool_ok("--check")

        # Source change fails the check, then sync updates pack and installed copies.
        source_skill = self.root / ".agents" / "skills" / "agent-command" / "SKILL.md"
        source_skill.write_bytes(source_skill.read_bytes() + b"\nSync test marker.\n")
        proc = self.tool_run("--check")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("differs from source", proc.stdout)
        self.assertIn("Synced", self.tool_ok().stdout)
        for rel_path in (
            "agent-packs/copilot/.github/skills/agent-command/SKILL.md",
            ".github/skills/agent-command/SKILL.md",
        ):
            text = (self.root / rel_path).read_text(encoding="utf-8")
            self.assertIn("Sync test marker.", text)
            self.assertIn(".github/skills/agent-command", text)
            self.assertNotIn(".agents/skills/agent-command", text)

        # A missing installed agent fails the check, then sync restores it.
        installed_guard = self.root / ".github" / "agents" / "agent-guard.agent.md"
        installed_guard.unlink()
        proc = self.tool_run("--check")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("installed agent missing", proc.stdout)
        self.tool_ok()
        self.assertTrue(installed_guard.is_file())
        self.tool_ok("--check")

    def test_repo_pack_check_passes(self):
        proc = self.ok(run([sys.executable, "-I", str(PACK_TOOL), "--check"], ROOT))
        self.assertIn("OK Copilot pack", proc.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
