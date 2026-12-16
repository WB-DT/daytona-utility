"""Check that the card files in `skills/` are staged copies only.

One source of truth: the `CARD.md` resource inside each account skill.
A skill that moved its card must have no file here, or the two can drift.
"""

from pathlib import Path

ROOT = Path("skills")

STAGED = []  # all 20 cards now live inside their skills

MIGRATED = [
    "skill-card-eval",
    "html-app-team",
    "app-horde-lead",
    "app-horde-newbie",
    "app-horde-power",
    "app-horde-chaos",
    "app-horde-a11y",
    "app-horde-mobile",
    "app-horde-fixtures",
    "app-horde-signin",
    "app-release-director",
    "app-fix-order",
    "app-release-packager",
    "app-security-pass",
    "app-perf-pass",
    "app-regression-pass",
    "skill-update-approver",
    "data-analytics",
    "conversation-tracking",
    "update-proposals",
]

MARKER = "> Staged copy. Not the record."
REQUIRED = [
    "- Owner:",
    "- Use when:",
    "- Inputs:",
    "- Output:",
    "- Proof:",
    "- Limits:",
    "- Case:",
    "- Pass rule:",
    "- Result:",
]

problems = []
for name in MIGRATED:
    if (ROOT / name / "CARD.md").exists():
        problems.append(f"{name}: copy here after the move; delete it, the skill holds the record")

for name in STAGED:
    card = ROOT / name / "CARD.md"
    if not card.exists():
        problems.append(f"{name}: staged card missing")
        continue
    text = card.read_text(encoding="utf-8")
    if MARKER not in text:
        problems.append(f"{name}: no staged-copy marker")
    for field in REQUIRED:
        if field not in text:
            problems.append(f"{name}: missing {field.strip('- ')}")
    if len(text.splitlines()) > 26:
        problems.append(f"{name}: card is longer than 26 lines")
    result = next((line for line in text.splitlines() if line.startswith("- Result:")), "")
    if "not run" not in result and "pass" not in result.lower() and "fail" not in result.lower():
        problems.append(f"{name}: result is not a run, pass or fail")

print("staged:", len(STAGED), "migrated:", len(MIGRATED))
print("problems:", problems or "none")
raise SystemExit(1 if problems else 0)
