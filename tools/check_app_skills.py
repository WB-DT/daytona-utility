"""Check the local app skills in .agents/skills.

Checks:
- The expected skills exist, each with SKILL.md and CARD.md.
- SKILL.md has YAML-style frontmatter with only name and description.
- name matches the folder; description is not empty.
- Files are UTF-8 with LF line endings and no byte-order mark.
- tools/<file> references in SKILL.md exist in tools/.
- skill names referenced in SKILL.md exist in .agents/skills/.
- bundled resources exist and match their tools/ copies.

Usage: python tools/check_app_skills.py
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / ".agents" / "skills"
TOOLS = ROOT / "tools"

EXPECTED = [
    "agent-command",
    "app-a11y-audit",
    "app-fix-order",
    "app-horde-a11y",
    "app-horde-chaos",
    "app-horde-fixtures",
    "app-horde-lead",
    "app-horde-mobile",
    "app-horde-newbie",
    "app-horde-power",
    "app-horde-signin",
    "app-perf-pass",
    "app-playwright-suite",
    "app-regression-pass",
    "app-release-director",
    "app-release-packager",
    "app-security-pass",
    "app-static-analysis",
    "app-threat-model",
    "core-web-vitals",
    "html-app-team",
    "outlook-alerts",
    "powerbi-audit",
    "powerbi-factory-ops",
    "powerbi-local-demo",
    "powerbi-report-cli",
    "powerbi-semantic-model",
]

# Extra files inside a skill folder, mapped to the tools/ file they must match.
BUNDLED = {
    "html-app-team": {
        "guide_deck.mjs": "guide_deck.mjs",
        "finish_guide.py": "finish_guide.py",
        "build_guide_pptx.py": "build_guide_pptx.py",
    },
}


def check_text(path: Path, problems: list[str]) -> str:
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        problems.append(f"{path.relative_to(ROOT)}: byte-order mark")
    if b"\r\n" in raw:
        problems.append(f"{path.relative_to(ROOT)}: CRLF line endings")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        problems.append(f"{path.relative_to(ROOT)}: not valid UTF-8")
        return ""


def parse_frontmatter(text: str, slug: str, problems: list[str]) -> None:
    if not text.startswith("---\n"):
        problems.append(f"{slug}: SKILL.md does not start with frontmatter")
        return
    end = text.find("\n---\n", 4)
    if end == -1:
        problems.append(f"{slug}: frontmatter has no closing ---")
        return
    fields: dict[str, str] = {}
    for line in text[4:end].splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = re.match(r"^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$", line)
        if not match:
            problems.append(f"{slug}: bad frontmatter line {line!r}")
            continue
        key, value = match.groups()
        if key in fields:
            problems.append(f"{slug}: duplicate frontmatter key {key}")
        fields[key] = value
    for key in fields:
        if key not in ("name", "description"):
            problems.append(f"{slug}: unexpected frontmatter key {key}")
    name = fields.get("name", "").strip()
    if name != slug:
        problems.append(f"{slug}: frontmatter name is {name!r}")
    raw_desc = fields.get("description", "").strip()
    if len(raw_desc) >= 2 and raw_desc[0] == raw_desc[-1] == '"':
        desc = raw_desc[1:-1]
        if '"' in desc or "\\" in desc:
            problems.append(f"{slug}: description has a bare quote or backslash")
    else:
        desc = raw_desc
        if raw_desc.startswith('"') or raw_desc.endswith('"'):
            problems.append(f"{slug}: description quotes are unbalanced")
    if not desc.strip():
        problems.append(f"{slug}: description is empty")


def main() -> int:
    problems: list[str] = []
    if not SKILLS.is_dir():
        print(f"Missing folder: {SKILLS}")
        return 1

    dirs = sorted(p for p in SKILLS.iterdir() if p.is_dir())
    names = [p.name for p in dirs]
    for name in EXPECTED:
        if name not in names:
            problems.append(f"missing skill folder: {name}")
    for name in names:
        if name not in EXPECTED:
            problems.append(f"unexpected skill folder: {name} (add it to EXPECTED)")

    skill_names = "|".join(re.escape(name) for name in sorted([*EXPECTED, "powerbi"], key=len, reverse=True))
    skill_ref = re.compile(rf"`((?:app|skill)-[a-z0-9-]+|{skill_names})`")

    for d in dirs:
        slug = d.name
        skill = d / "SKILL.md"
        card = d / "CARD.md"
        if not skill.exists():
            problems.append(f"{slug}: missing SKILL.md")
            continue
        if not card.exists():
            problems.append(f"{slug}: missing CARD.md")
        text = check_text(skill, problems)
        if text:
            parse_frontmatter(text, slug, problems)
            for tool_name in sorted(set(re.findall(r"tools/([A-Za-z0-9_.-]+\.(?:mjs|js|cjs|py))", text))):
                if not (TOOLS / tool_name).exists():
                    problems.append(f"{slug}: SKILL.md names tools/{tool_name} but it does not exist")
            for token in sorted(set(skill_ref.findall(text))):
                if not (SKILLS / token).is_dir():
                    problems.append(f"{slug}: SKILL.md names skill {token} but it is not local")
        if card.exists():
            card_text = check_text(card, problems)
            if card_text:
                first = card_text.splitlines()[0] if card_text.splitlines() else ""
                if not (first.startswith("# Card") or first.startswith("# CARD")) or slug not in first:
                    problems.append(f"{slug}: CARD.md title does not name the skill")
        for bundled, tool_file in BUNDLED.get(slug, {}).items():
            bundled_path = d / bundled
            tool_path = TOOLS / tool_file
            if not bundled_path.exists():
                problems.append(f"{slug}: missing bundled resource {bundled}")
            else:
                check_text(bundled_path, problems)
            if not tool_path.exists():
                problems.append(f"{slug}: tools/{tool_file} is missing")
            elif bundled_path.exists():
                bundled_text = bundled_path.read_bytes().replace(b"\r\n", b"\n")
                tool_text = tool_path.read_bytes().replace(b"\r\n", b"\n")
                if bundled_text != tool_text:
                    problems.append(f"{slug}: bundled {bundled} differs from tools/{tool_file}")

    print(f"checked {len(dirs)} skills")
    if problems:
        for problem in problems:
            print(f"FAIL {problem}")
        print(f"{len(problems)} problem(s)")
        return 1
    print("problems: none")
    return 0


if __name__ == "__main__":
    sys.exit(main())
