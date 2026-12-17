"""Basic structural checks for the extended Action Tracker PBIP.

Checks model refs, table columns/measures, relationships and PBIR visual field
references. This is not a full TMDL compiler, but catches missing tables,
columns or measures and raw source-prefix leaks in the report JSON.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEF = ROOT / "Action Tracker.SemanticModel" / "definition"
REPORT = ROOT / "Action Tracker.Report" / "definition"


def unquote(value: str) -> str:
    value = value.strip()
    if value.startswith("'") and value.endswith("'"):
        return value[1:-1].replace("''", "'")
    return value


def split_ref(value: str):
    value = value.strip()
    if value.startswith("'"):
        end = value.find("'", 1)
        table = value[1:end]
        rest = value[end + 1:].lstrip(".")
        return table, unquote(rest)
    table, _, col = value.partition(".")
    return table, unquote(col)


tables = {}
for path in sorted((DEF / "tables").glob("*.tmdl")):
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    m = re.search(r"^table\s+(.+?)\s*$", text, re.M)
    if not m:
        continue
    table = unquote(m.group(1))
    columns = set()
    measures = set()
    for line in text.split("\n"):
        cm = re.match(r"^\tcolumn\s+(.+?)(?:\s*=\s*.*)?$", line)
        if cm:
            columns.add(unquote(cm.group(1)))
        mm = re.match(r"^\tmeasure\s+(.+?)\s*=", line)
        if mm:
            measures.add(unquote(mm.group(1)))
    tables[table] = {"columns": columns, "measures": measures, "file": path.name}

errors = []
warnings = []

# Model refs.
model = (DEF / "model.tmdl").read_text(encoding="utf-8").replace("\r\n", "\n")
refs = {unquote(x) for x in re.findall(r"^ref table\s+(.+?)\s*$", model, re.M)}
for table in tables:
    if table not in refs:
        errors.append(f"table {table!r} is not referenced in model.tmdl")
for ref in refs:
    if ref not in tables and not ref.startswith(("DateTableTemplate_", "LocalDateTable_")):
        errors.append(f"model.tmdl refs missing table {ref!r}")

# Portable local data binding.
expressions_text = (DEF / "expressions.tmdl").read_text(encoding="utf-8").replace("\r\n", "\n")
data_folder_parameter = "expression DataFolder =" in expressions_text
if not data_folder_parameter:
    errors.append("expressions.tmdl is missing the DataFolder parameter")
local_path_hits = []
local_path_pattern = re.compile(r"(?i)(?:[A-Za-z]:[/\\\\]Users[/\\\\]|/Users/[^/\\s\"]+/)")
build_scripts = [p for p in sorted((ROOT / "build").glob("*.py")) if p.name != "validate_pbip.py"]
for path in [*sorted(DEF.rglob("*.tmdl")), *build_scripts]:
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    if local_path_pattern.search(text):
        local_path_hits.append(path.relative_to(ROOT).as_posix())
if local_path_hits:
    errors.append(f"hard-coded local user paths found in: {local_path_hits}")

# Relationships.
rels = (DEF / "relationships.tmdl").read_text(encoding="utf-8").replace("\r\n", "\n")
for from_raw, to_raw in re.findall(r"fromColumn:\s*(.+?)\n\ttoColumn:\s*(.+?)(?:\n|$)", rels):
    for side, raw in [("from", from_raw), ("to", to_raw)]:
        table, col = split_ref(raw)
        if table not in tables:
            errors.append(f"relationship {side} table missing: {raw!r}")
        elif col not in tables[table]["columns"]:
            errors.append(f"relationship {side} column missing: {raw!r}")

# Report field refs.
report_cr714 = []
field_refs = set()
for path in REPORT.rglob("*.json"):
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    if "cr714_" in text:
        report_cr714.append(str(path.relative_to(REPORT)))
    try:
        data = json.loads(text)
    except Exception:
        continue
    stack = [data]
    while stack:
        node = stack.pop()
        if isinstance(node, dict):
            field = node.get("field")
            if isinstance(field, dict):
                for kind in ("Column", "Measure"):
                    if kind in field and isinstance(field[kind], dict):
                        expr = field[kind].get("Expression", {})
                        ref = expr.get("SourceRef", {}) if isinstance(expr, dict) else {}
                        entity = ref.get("Entity")
                        prop = field[kind].get("Property")
                        if entity and prop:
                            field_refs.add((entity, kind, prop))
            stack.extend(node.values())
        elif isinstance(node, list):
            stack.extend(node)

for entity, kind, prop in sorted(field_refs):
    if entity not in tables:
        errors.append(f"report references missing table {entity!r} ({kind} {prop!r})")
        continue
    bucket = "columns" if kind == "Column" else "measures"
    if prop not in tables[entity][bucket]:
        errors.append(f"report references missing {kind.lower()} {entity}.{prop}")
if report_cr714:
    errors.append(f"report JSON contains raw source prefixes in: {report_cr714}")

pages = json.loads((REPORT / "pages" / "pages.json").read_text(encoding="utf-8"))
if len(pages.get("pageOrder", [])) != 15:
    errors.append(f"expected 15 report pages, found {len(pages.get('pageOrder', []))}")

print(json.dumps({
    "tables": len(tables),
    "reportFieldRefs": len(field_refs),
    "pages": len(pages.get("pageOrder", [])),
    "rawPrefixLeaksInReport": report_cr714,
    "dataFolderParameter": data_folder_parameter,
    "localPathLeaks": local_path_hits,
    "errors": errors,
    "warnings": warnings,
}, indent=2))
raise SystemExit(1 if errors else 0)
