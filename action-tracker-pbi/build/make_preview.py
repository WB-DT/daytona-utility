"""Create a preview copy of the PBIP whose import tables read the local test data JSON.

Use this copy for Power BI Desktop screenshots of the report layout with data.
The production PBIP keeps the Dataverse M sources.
"""
from __future__ import annotations

import json
import re
import shutil
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PREVIEW = Path(tempfile.gettempdir()) / "action-tracker-preview"
DATA = (PREVIEW / "test-data").as_posix()

if PREVIEW.exists():
    shutil.rmtree(PREVIEW)
shutil.copytree(ROOT, PREVIEW, ignore=shutil.ignore_patterns("build", "screenshots", "__pycache__"))
cache = PREVIEW / "Action Tracker.SemanticModel" / ".pbi" / "cache.abf"
if cache.exists():
    cache.unlink()

DEF = PREVIEW / "Action Tracker.SemanticModel" / "definition" / "tables"
expression_path = PREVIEW / "Action Tracker.SemanticModel" / "definition" / "expressions.tmdl"
expression_text = expression_path.read_text(encoding="utf-8").replace("\r\n", "\n")
expression_text, count = re.subn(
    r'(?m)^expression DataFolder = "[^"]*"',
    lambda _match: f'expression DataFolder = "{DATA}"',
    expression_text,
)
if count != 1:
    raise SystemExit("DataFolder parameter not found in expressions.tmdl")
expression_path.write_text(expression_text, encoding="utf-8", newline="\n")


def replace_partition(path: Path, table: str, m_code: str) -> None:
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    marker = re.search(rf"\tpartition {re.escape(table)} = m\n\t\tmode: import\n\t\tsource =\n", text)
    if not marker:
        raise SystemExit(f"partition not found in {path}")
    head = text[:marker.end()]
    tail = ""
    # Keep trailing annotation lines if any.
    after = text[marker.end():]
    ann = re.search(r"\n\n\tannotation PBI_ResultType = Table\s*$", after)
    if ann:
        tail = ann.group(0)
    indented = "\n".join("\t\t\t\t" + line for line in m_code.rstrip().split("\n"))
    path.write_text(head + indented + "\n" + tail + "\n", encoding="utf-8", newline="\n")


def json_m(file_name: str, columns: list[tuple[str, str]], add_rep_key: bool = False) -> str:
    path = f"{DATA}/{file_name}"
    lines = [
        "let",
        f'    Source = Json.Document(File.Contents("{path}")),',
        "    Rows = Table.FromRecords(Source),",
    ]
    transforms = []
    for name, typ in columns:
        if typ == "datetime":
            transforms.append((name, "datetime", None))
        else:
            transforms.append((name, typ, None))
    # Replace date text with datetime values and type all columns.
    step = "Rows"
    for name, typ, _ in transforms:
        if typ == "datetime":
            lines.append(
                f'    Parsed_{name} = Table.TransformColumns({step}, {{{{"{name}", each try DateTimeZone.RemoveZone(DateTimeZone.From(Text.From(_))) otherwise null, type nullable datetime}}}}),'
            )
            step = f"Parsed_{name}"
    type_pairs = []
    for name, typ in columns:
        mtype = {"datetime": "type datetime", "string": "type text", "int64": "Int64.Type"}.get(typ, "type text")
        if typ == "datetime":
            mtype = "type nullable datetime"
        type_pairs.append(f'{{"{name}", {mtype}}}')
    lines.append(f'    Typed = Table.TransformColumnTypes({step}, {{{", ".join(type_pairs)}}}),')
    final = "Typed"
    if add_rep_key:
        lines.append(f'    AddedRepKey = Table.AddColumn({final}, "RepKey", each Text.Lower(Text.Trim(try Text.From([AccountRep]) otherwise "")), type text),')
        final = "AddedRepKey"
    lines.append(f"    Selected = Table.SelectColumns({final}, {{{', '.join(json.dumps(c[0]) for c in columns)}{', \"RepKey\"' if add_rep_key else ''}}}, MissingField.UseNull)")
    lines.append("in")
    lines.append("    Selected")
    return "\n".join(lines)


def json_m_org(file_name: str) -> str:
    path = f"{DATA}/{file_name}"
    return "\n".join([
        "let",
        f'    Source = Json.Document(File.Contents("{path}")),',
        "    Rows = Table.FromRecords(Source),",
        '    Typed = Table.TransformColumnTypes(Rows, {{"Rep", type text}, {"Manager", type text}, {"SR Manager", type text}, {"Department", type text}}),',
        '    AddedRepKey = Table.AddColumn(Typed, "RepKey", each Text.Lower(Text.Trim([Rep])), type text),',
        "    Selected = Table.SelectColumns(AddedRepKey, {\"RepKey\", \"Rep\", \"Manager\", \"SR Manager\", \"Department\"})",
        "in",
        "    Selected",
    ])


replace_partition(
    DEF / "ACT_Audits_Prepared.tmdl", "ACT_Audits_Prepared",
    json_m("audits.json", [
        ("auditid", "string"), ("FactRecordID", "string"), ("createdon", "datetime"),
        ("action", "int64"), ("operation", "int64"), ("AuditUser", "string"),
    ])
)
replace_partition(
    DEF / "ACT_Audit_Changes.tmdl", "ACT_Audit_Changes",
    json_m("audit_changes.json", [
        ("auditid", "string"), ("FactRecordID", "string"), ("createdon", "datetime"),
        ("AuditUser", "string"), ("Field", "string"), ("OldValue", "string"), ("NewValue", "string"),
    ])
)
replace_partition(
    DEF / "ACT_Facts.tmdl", "ACT_Facts",
    json_m("facts.json", [
        ("FactRecordID", "string"), ("FactCreatedOn", "datetime"), ("FactCreatedBy", "string"),
        ("AccountNumber", "string"), ("AccountRep", "string"), ("RepFromNote", "string"),
        ("FactAction", "string"), ("FactActionFromNoteTag", "string"), ("FactEffectiveAction", "string"),
        ("FactActivityDate", "datetime"), ("ActivityType", "string"), ("IsEmailActivityRaw", "string"),
        ("EmailStatus", "string"), ("FactNoteText", "string"), ("RecordStatus", "string"),
    ], add_rep_key=True)
)
replace_partition(
    DEF / "ACT_Facts_3Month_Only.tmdl", "ACT_Facts_3Month_Only",
    json_m("facts_3month.json", [
        ("FactRecordID", "string"), ("FactCreatedOn", "datetime"), ("FactCreatedBy", "string"),
        ("AccountNumber", "string"), ("AccountRep", "string"), ("RepFromNote", "string"),
        ("FactAction", "string"), ("FactActionFromNoteTag", "string"), ("FactEffectiveAction", "string"),
        ("FactActivityDate", "datetime"), ("ActivityType", "string"), ("IsEmailActivityRaw", "string"),
        ("EmailStatus", "string"), ("FactNoteText", "string"), ("RecordStatus", "string"),
        ("HorizonMonth", "string"),
    ], add_rep_key=True)
)
replace_partition(DEF / "ACT_Org_Hierarchy.tmdl", "ACT_Org_Hierarchy", json_m_org("org.json"))

print(f"Preview PBIP ready: {PREVIEW / 'Action Tracker.pbip'}")
