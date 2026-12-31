#!/usr/bin/env python3
"""Build or check the Copilot agent-command pack from the Freebuff skill.

Usage:
  uv run --no-project python -I tools/package_agent_command.py
  uv run --no-project python -I tools/package_agent_command.py --check
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path
from typing import Dict, List, Tuple

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SKILL = ROOT / ".agents" / "skills" / "agent-command"
PACK = ROOT / "agent-packs" / "copilot"
PACK_GITHUB = PACK / ".github"
DEST_SKILL = PACK_GITHUB / "skills" / "agent-command"
AGENTS_DIR = PACK_GITHUB / "agents"
README = PACK / "README.md"
INSTRUCTIONS = PACK_GITHUB / "copilot-instructions.md"
INSTALLED_GITHUB = ROOT / ".github"
INSTALLED_SKILL = INSTALLED_GITHUB / "skills" / "agent-command"
INSTALLED_AGENTS = INSTALLED_GITHUB / "agents"
INSTALLED_INSTRUCTIONS = INSTALLED_GITHUB / "copilot-instructions.md"

ROLE_AGENTS = [
    "agent-command.agent.md",
    "agent-scout.agent.md",
    "agent-builder.agent.md",
    "agent-data.agent.md",
    "agent-qa.agent.md",
    "agent-guard.agent.md",
    "agent-release.agent.md",
]
TEXT_SUFFIXES = {".md", ".py", ".json", ".txt", ".yml", ".yaml"}
SKIP_PARTS = {"__pycache__", ".pytest_cache"}
SKIP_SUFFIXES = {".pyc", ".pyo"}
REPLACEMENTS = [
    (".agents/skills/agent-command", ".github/skills/agent-command"),
]


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def source_files() -> List[Path]:
    files: List[Path] = []
    for path in sorted(SOURCE_SKILL.rglob("*")):
        if not path.is_file():
            continue
        if any(part in SKIP_PARTS for part in path.parts):
            continue
        if path.suffix.lower() in SKIP_SUFFIXES:
            continue
        files.append(path)
    return files


def expected_files() -> Dict[str, bytes]:
    expected: Dict[str, bytes] = {}
    for path in source_files():
        rel_path = path.relative_to(SOURCE_SKILL).as_posix()
        raw = path.read_bytes()
        if path.suffix.lower() in TEXT_SUFFIXES:
            text = raw.decode("utf-8").replace("\r\n", "\n")
            for old, new in REPLACEMENTS:
                text = text.replace(old, new)
            raw = text.encode("utf-8")
        expected[rel_path] = raw
    return expected


def read_tree(base: Path) -> Dict[str, bytes]:
    found: Dict[str, bytes] = {}
    if not base.is_dir():
        return found
    for path in sorted(base.rglob("*")):
        if path.is_file():
            found[path.relative_to(base).as_posix()] = path.read_bytes()
    return found


def existing_files() -> Dict[str, bytes]:
    return read_tree(DEST_SKILL)


def clear_dir(path: Path) -> None:
    if path.is_dir():
        shutil.rmtree(path)


def write_tree(base: Path, files: Dict[str, bytes]) -> None:
    clear_dir(base)
    for rel_path, data in files.items():
        target = base / rel_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def sync_pack() -> Tuple[bool, List[str]]:
    expected = expected_files()
    changed = existing_files() != expected
    if changed:
        write_tree(DEST_SKILL, expected)
    return changed, sorted(expected)


def sync_installed() -> bool:
    changed = False
    expected = expected_files()
    if read_tree(INSTALLED_SKILL) != expected:
        write_tree(INSTALLED_SKILL, expected)
        changed = True
    for filename in ROLE_AGENTS:
        source = AGENTS_DIR / filename
        if not source.is_file():
            continue
        target = INSTALLED_AGENTS / filename
        data = source.read_bytes()
        if not target.is_file() or target.read_bytes() != data:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            changed = True
    if INSTRUCTIONS.is_file():
        data = INSTRUCTIONS.read_bytes()
        if not INSTALLED_INSTRUCTIONS.is_file() or INSTALLED_INSTRUCTIONS.read_bytes() != data:
            INSTALLED_INSTRUCTIONS.parent.mkdir(parents=True, exist_ok=True)
            INSTALLED_INSTRUCTIONS.write_bytes(data)
            changed = True
    return changed


def parse_frontmatter(text: str) -> Tuple[Dict[str, str], str, List[str]]:
    problems: List[str] = []
    if not text.startswith("---\n"):
        return {}, text, ["missing opening front matter"]
    end = text.find("\n---\n", 4)
    if end == -1:
        return {}, text, ["missing closing front matter"]
    header = text[4:end]
    body = text[end + 5:]
    fields: Dict[str, str] = {}
    for line in header.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = re.match(r"^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$", line)
        if not match:
            problems.append(f"bad front matter line: {line!r}")
            continue
        key, value = match.groups()
        if key in fields:
            problems.append(f"duplicate front matter key: {key}")
        fields[key] = value.strip()
    return fields, body, problems


def check_text_file(path: Path, problems: List[str]) -> str:
    if not path.is_file():
        problems.append(f"missing file: {rel(path)}")
        return ""
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        problems.append(f"{rel(path)}: byte-order mark")
    if b"\r\n" in raw:
        problems.append(f"{rel(path)}: CRLF line endings")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        problems.append(f"{rel(path)}: not valid UTF-8")
        return ""


def check_pack(problems: List[str]) -> None:
    if not SOURCE_SKILL.is_dir():
        problems.append(f"missing source skill: {rel(SOURCE_SKILL)}")
        return
    expected = expected_files()
    actual = existing_files()
    for rel_path in sorted(set(expected) | set(actual)):
        if rel_path not in actual:
            problems.append(f"pack skill missing: {rel_path}")
        elif rel_path not in expected:
            problems.append(f"pack skill has extra file: {rel_path}")
        elif expected[rel_path] != actual[rel_path]:
            problems.append(f"pack skill differs from source: {rel_path}")

    # Installed repo copy under .github/ (what Copilot reads here).
    installed_skill = read_tree(INSTALLED_SKILL)
    for rel_path in sorted(set(expected) | set(installed_skill)):
        if rel_path not in installed_skill:
            problems.append(f"installed skill missing: {rel_path}")
        elif rel_path not in expected:
            problems.append(f"installed skill has extra file: {rel_path}")
        elif expected[rel_path] != installed_skill[rel_path]:
            problems.append(f"installed skill differs from source: {rel_path}")
    installed_agents = sorted(p.name for p in INSTALLED_AGENTS.glob("*.agent.md")) if INSTALLED_AGENTS.is_dir() else []
    for filename in ROLE_AGENTS:
        source_agent = AGENTS_DIR / filename
        target_agent = INSTALLED_AGENTS / filename
        if filename not in installed_agents:
            problems.append(f"installed agent missing: {rel(target_agent)}")
        elif source_agent.is_file() and source_agent.read_bytes() != target_agent.read_bytes():
            problems.append(f"installed agent differs from pack: {rel(target_agent)}")
    for filename in installed_agents:
        if filename not in ROLE_AGENTS:
            problems.append(f"installed agents folder has unexpected file {filename}")
    check_text_file(INSTALLED_INSTRUCTIONS, problems)
    if INSTALLED_INSTRUCTIONS.is_file() and INSTRUCTIONS.is_file():
        if INSTALLED_INSTRUCTIONS.read_bytes() != INSTRUCTIONS.read_bytes():
            problems.append(f"installed instructions differ from pack: {rel(INSTALLED_INSTRUCTIONS)}")

    # Source skill checks.
    skill_text = check_text_file(SOURCE_SKILL / "SKILL.md", problems)
    fields, body, fm_problems = parse_frontmatter(skill_text)
    problems.extend(f"SKILL.md: {item}" for item in fm_problems)
    if fields.get("name") != "agent-command":
        problems.append(f"SKILL.md: name is {fields.get('name')!r}, expected 'agent-command'")
    if not fields.get("description"):
        problems.append("SKILL.md: description is empty")
    if not body.strip():
        problems.append("SKILL.md: body is empty")
    check_text_file(SOURCE_SKILL / "CARD.md", problems)
    for reference in ("roles.md", "workflow.md", "state-and-handoff.md"):
        text = check_text_file(SOURCE_SKILL / "references" / reference, problems)
        if text and reference not in skill_text:
            problems.append(f"SKILL.md does not mention references/{reference}")
    script_text = check_text_file(SOURCE_SKILL / "scripts" / "agent_state.py", problems)
    if script_text:
        try:
            compile(script_text, rel(SOURCE_SKILL / "scripts" / "agent_state.py"), "exec")
        except SyntaxError as exc:
            problems.append(f"agent_state.py: syntax error: {exc}")

    # Copilot pack files.
    if not README.is_file():
        problems.append(f"missing file: {rel(README)}")
    else:
        check_text_file(README, problems)
    check_text_file(INSTRUCTIONS, problems)

    names: Dict[str, str] = {}
    for filename in ROLE_AGENTS:
        path = AGENTS_DIR / filename
        text = check_text_file(path, problems)
        if not text:
            continue
        agent_fields, agent_body, agent_problems = parse_frontmatter(text)
        problems.extend(f"{filename}: {item}" for item in agent_problems)
        name = agent_fields.get("name", "")
        desc = agent_fields.get("description", "")
        if not name:
            problems.append(f"{filename}: name is required")
        if not desc:
            problems.append(f"{filename}: description is required")
        if len(agent_body.strip()) < 120:
            problems.append(f"{filename}: body is too short")
        if len(agent_body) > 30000:
            problems.append(f"{filename}: prompt exceeds 30000 characters")
        if name in names:
            problems.append(f"{filename}: duplicate name {name!r} also used by {names[name]}")
        names[name] = filename
        if not agent_fields.get("model"):
            pass  # No hardcoded model is intentional.
        # Every .github/... path named in an agent must exist in the pack and installed copy.
        for match in re.findall(r"\.github/[A-Za-z0-9_./-]+", agent_body):
            candidate = match.rstrip(".,;:)")
            if candidate.endswith("/"):
                candidate = candidate[:-1]
            if not (PACK / candidate).exists():
                problems.append(f"{filename}: names missing path {candidate} in pack")
            if not (ROOT / candidate).exists():
                problems.append(f"{filename}: names missing path {candidate} in repo")

    pack_agents = sorted(p.name for p in AGENTS_DIR.glob("*.agent.md")) if AGENTS_DIR.is_dir() else []
    for filename in ROLE_AGENTS:
        if filename not in pack_agents:
            problems.append(f"agents folder is missing {filename}")
    for filename in pack_agents:
        if filename not in ROLE_AGENTS:
            problems.append(f"agents folder has unexpected file {filename}")

    master = (AGENTS_DIR / "agent-command.agent.md").read_text(encoding="utf-8") if (AGENTS_DIR / "agent-command.agent.md").is_file() else ""
    for required in ("Agent Scout", "Agent Builder", "Agent Data", "Agent QA", "Agent Guard", "Agent Release"):
        if required not in master:
            problems.append(f"agent-command.agent.md does not mention {required}")
    for path_text in (".github/copilot-instructions.md", ".github/skills/agent-command/SKILL.md"):
        if path_text not in master:
            problems.append(f"agent-command.agent.md does not point to {path_text}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build or check the Copilot agent-command pack.")
    parser.add_argument("--check", action="store_true", help="Report drift and problems without writing.")
    args = parser.parse_args()

    problems: List[str] = []
    if args.check:
        check_pack(problems)
        if problems:
            for problem in problems:
                print(f"FAIL {problem}")
            print(f"{len(problems)} problem(s)")
            return 1
        print(f"OK Copilot pack and installed .github copy match source ({len(expected_files())} skill files, {len(ROLE_AGENTS)} agents)")
        return 0

    changed, files = sync_pack()
    installed_changed = sync_installed()
    check_pack(problems)
    if changed:
        print(f"Synced {len(files)} skill files into {rel(DEST_SKILL)}")
    else:
        print(f"Copilot skill copy already matched ({len(files)} files)")
    if installed_changed:
        print(f"Synced installed Copilot files into {rel(INSTALLED_GITHUB)}")
    else:
        print(f"Installed Copilot copy already matched ({rel(INSTALLED_GITHUB)})")
    if problems:
        for problem in problems:
            print(f"FAIL {problem}")
        print(f"{len(problems)} problem(s)")
        return 1
    print(f"OK Copilot pack and installed .github copy ({len(expected_files())} skill files, {len(ROLE_AGENTS)} agents)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
