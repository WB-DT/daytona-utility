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


def run(cmd, cwd):
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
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


class AgentStateLifecycleTest(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp(prefix="agent-command-lifecycle-"))
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        self.root = tmp
        git(tmp, "init", "-q")
        (tmp / "notes.txt").write_text("base\n", encoding="utf-8")
        git(tmp, "add", "notes.txt")
        git(tmp, "commit", "-q", "-m", "base")

    def read_state(self, run_id):
        path = self.root / ".agent-runs" / run_id / "state.json"
        return json.loads(path.read_text(encoding="utf-8"))

    def read_history(self, run_id):
        path = self.root / ".agent-runs" / run_id / "history.jsonl"
        lines = path.read_text(encoding="utf-8").splitlines()
        return [json.loads(line) for line in lines if line.strip()]

    def test_lifecycle(self):
        root = self.root

        proc = state_run(
            root,
            "init",
            "--goal", "Run the repeatable lifecycle test",
            "--slug", "lifecycle",
            "--tier", "deep",
            "--constraint", "No push",
        )
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        run_dirs = list((root / ".agent-runs").iterdir())
        self.assertEqual(len(run_dirs), 1)
        run_id = run_dirs[0].name
        self.assertTrue(run_id.endswith("-lifecycle"), run_id)
        for name in ("state.json", "history.jsonl", "handoff.md"):
            self.assertTrue((run_dirs[0] / name).is_file(), name)

        proc = state_run(root, "validate", "--run", run_id)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn(f"OK {run_id}", proc.stdout)

        # A skipped stage without a reason is refused and leaves state unchanged.
        state_path = run_dirs[0] / "state.json"
        before = state_path.read_text(encoding="utf-8")
        proc = state_run(root, "checkpoint", "--run", run_id, "--stage", "recon", "--status", "skipped")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("Skipped stages need a reason", proc.stderr)
        self.assertEqual(state_path.read_text(encoding="utf-8"), before)

        # Model switch prompt saves the run as waiting and refreshes the handoff.
        proc = state_run(
            root,
            "switch-prompt",
            "--run", run_id,
            "--to-tier", "light",
            "--reason", "Recon fits the light tier",
            "--next-stage", "recon",
        )
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("MODEL SWITCH SUGGESTED", proc.stdout)
        state = self.read_state(run_id)
        self.assertEqual(state["status"], "awaiting-model-switch")
        self.assertEqual(state["model"]["pending_switch"]["to_tier"], "light")
        handoff = (run_dirs[0] / "handoff.md").read_text(encoding="utf-8")
        self.assertIn("Pending switch: deep -> light", handoff)

        proc = state_run(root, "resume", "--run", run_id, "--json")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(json.loads(proc.stdout)["drift"], [])

        # A new file shows as dirty drift on resume.
        (root / "dirty.txt").write_text("new\n", encoding="utf-8")
        proc = state_run(root, "resume", "--run", run_id, "--json")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        drift = json.loads(proc.stdout)["drift"]
        self.assertTrue(any("Working tree changed" in item for item in drift), drift)
        self.assertTrue(any("dirty.txt" in item for item in drift), drift)

        # A new commit shows as HEAD drift on the status alias.
        git(root, "add", "dirty.txt")
        git(root, "commit", "-q", "-m", "dirty change")
        proc = state_run(root, "status", "--run", run_id, "--json")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        drift = json.loads(proc.stdout)["drift"]
        self.assertTrue(any("HEAD changed" in item for item in drift), drift)

        # Resume checkpoint resolves the pending switch and records history.
        proc = state_run(
            root,
            "checkpoint",
            "--run", run_id,
            "--stage", "recon",
            "--status", "passed",
            "--tier", "standard",
            "--event", "resume",
            "--note", "Resumed after switch",
            "--check", "lifecycle=pass:state ok",
        )
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        state = self.read_state(run_id)
        self.assertNotIn("pending_switch", state["model"])
        self.assertEqual(state["model"]["current_tier"], "standard")
        last = self.read_history(run_id)[-1]
        self.assertEqual(last["event"], "resume")
        self.assertEqual(last["resolved_switch"]["to_tier"], "light")

        # model_lock blocks a new switch prompt until it is cleared.
        proc = state_run(root, "checkpoint", "--run", run_id, "--param", "model_lock=true",
                         "--note", "Lock model")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        proc = state_run(root, "switch-prompt", "--run", run_id, "--to-tier", "light",
                         "--reason", "Should be blocked")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("model_lock is on", proc.stderr)
        proc = state_run(root, "checkpoint", "--run", run_id, "--param", "model_lock=false",
                         "--note", "Unlock model")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

        # Finish the remaining stages; fix is skipped with a reason.
        for stage in ("plan", "execute", "verify"):
            proc = state_run(root, "checkpoint", "--run", run_id, "--stage", stage, "--status", "passed")
            self.assertEqual(proc.returncode, 0, f"{stage}: {proc.stdout}{proc.stderr}")
        proc = state_run(root, "checkpoint", "--run", run_id, "--stage", "fix", "--status", "skipped",
                         "--note", "No defects found")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        for stage in ("close", "retro"):
            proc = state_run(root, "checkpoint", "--run", run_id, "--stage", stage, "--status", "passed")
            self.assertEqual(proc.returncode, 0, f"{stage}: {proc.stdout}{proc.stderr}")

        state = self.read_state(run_id)
        self.assertEqual(state["status"], "done")
        self.assertEqual(state["stage"], "retro")
        proc = state_run(root, "validate", "--run", run_id)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn(f"OK {run_id}", proc.stdout)
        proc = state_run(root, "list")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn(run_id, proc.stdout)


class CopilotPackSyncTest(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp(prefix="agent-command-pack-"))
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        self.root = tmp
        ignore = shutil.ignore_patterns("__pycache__", "*.pyc")
        copies = [
            (ROOT / ".agents" / "skills" / "agent-command", tmp / ".agents" / "skills" / "agent-command"),
            (ROOT / "agent-packs" / "copilot", tmp / "agent-packs" / "copilot"),
            (ROOT / ".github" / "skills" / "agent-command", tmp / ".github" / "skills" / "agent-command"),
            (ROOT / ".github" / "agents", tmp / ".github" / "agents"),
        ]
        for source, target in copies:
            self.assertTrue(source.is_dir(), source)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(source, target, ignore=ignore)
        shutil.copy2(ROOT / ".github" / "copilot-instructions.md", tmp / ".github" / "copilot-instructions.md")
        (tmp / "tools").mkdir()
        shutil.copy2(PACK_TOOL, tmp / "tools" / "package_agent_command.py")
        self.tool = tmp / "tools" / "package_agent_command.py"

    def tool_run(self, *args):
        return run([sys.executable, "-I", str(self.tool), *args], self.root)

    def test_sync_repairs_source_and_installed_drift(self):
        proc = self.tool_run("--check")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

        # Source change fails the check, then sync updates pack and installed copies.
        source_skill = self.root / ".agents" / "skills" / "agent-command" / "SKILL.md"
        with source_skill.open("a", encoding="utf-8", newline="\n") as handle:
            handle.write("\nSync test marker.\n")
        proc = self.tool_run("--check")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("differs from source", proc.stdout)
        proc = self.tool_run()
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("Synced", proc.stdout)
        proc = self.tool_run("--check")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        for rel in (
            "agent-packs/copilot/.github/skills/agent-command/SKILL.md",
            ".github/skills/agent-command/SKILL.md",
        ):
            text = (self.root / rel).read_text(encoding="utf-8")
            self.assertIn("Sync test marker.", text)
            self.assertIn(".github/skills/agent-command", text)
            self.assertNotIn(".agents/skills/agent-command", text)

        # A missing installed agent fails the check, then sync restores it.
        installed_guard = self.root / ".github" / "agents" / "agent-guard.agent.md"
        installed_guard.unlink()
        proc = self.tool_run("--check")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("installed agent missing", proc.stdout)
        proc = self.tool_run()
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertTrue(installed_guard.is_file())
        proc = self.tool_run("--check")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

    def test_repo_pack_check_passes(self):
        proc = run([sys.executable, "-I", str(PACK_TOOL), "--check"], ROOT)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("OK Copilot pack", proc.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
