"""Basic structural checks for the extended Action Tracker PBIP.

Checks model refs, table columns/measures, relationships and PBIR visual field
references. This is not a full TMDL compiler, but catches missing tables,
columns or measures and raw source-prefix leaks in the report JSON.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEF = ROOT / "Action Tracker.SemanticModel" / "definition"
TABLES = DEF / "tables"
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
rel_pairs = []
for from_raw, to_raw in re.findall(r"fromColumn:\s*(.+?)\n\ttoColumn:\s*(.+?)(?:\n|$)", rels):
    rel_pairs.append((from_raw.strip(), to_raw.strip()))
    for side, raw in [("from", from_raw), ("to", to_raw)]:
        table, col = split_ref(raw)
        if table not in tables:
            errors.append(f"relationship {side} table missing: {raw!r}")
        elif col not in tables[table]["columns"]:
            errors.append(f"relationship {side} column missing: {raw!r}")
expected_rels = [
    ("Sales.OrderAccount", "Customers.'Account Number'"),
    ("Sales.SalesRepKey", "'Sales Reps'.RepKey"),
    ("Sales.ItemID", "Items.'Item ID'"),
    ("Sales.InvoiceDate", "Calendar.Date"),
    ("'Sales Reps'.RepKey", "ACT_Org_Hierarchy.RepKey"),
    ("Calls.CallDate", "Calendar.Date"),
    ("'Call Hours'.CallDate", "Calendar.Date"),
    ("Logins.LoginMonth", "'Login Monthly'.MonthKey"),
]
for wanted in expected_rels:
    if wanted not in rel_pairs:
        errors.append(f"missing expected relationship: {wanted[0]} -> {wanted[1]}")
if len(rel_pairs) != 13:
    errors.append(f"expected 13 relationships, found {len(rel_pairs)}")

# Sort columns for month labels.
calendar_text = (TABLES / "Calendar.tmdl").read_text(encoding="utf-8")
login_monthly_text = (TABLES / "Login Monthly.tmdl").read_text(encoding="utf-8")
if "sortByColumn: 'Month Sort'" not in calendar_text:
    errors.append("Calendar Month Name is missing sortByColumn Month Sort")
if "sortByColumn: MonthKey" not in login_monthly_text:
    errors.append("Login Monthly MonthName is missing sortByColumn MonthKey")

# Local data integrity and sanity checks.
def load_json(name):
    return json.loads((ROOT / "test-data" / name).read_text(encoding="utf-8"))

sales_rows = load_json("sales.json")
sales_reps = load_json("sales_reps.json")
org_rows = load_json("org.json")
calendar_rows = load_json("calendar.json")
calls_rows = load_json("calls.json")
call_hours_rows = load_json("call_hours.json")
logins_rows = load_json("logins.json")
login_monthly_rows = load_json("login_monthly.json")
catalog_rows = load_json("report_catalog.json")

rep_keys = [r.get("RepKey") for r in sales_reps]
if not rep_keys or len(rep_keys) != len(set(rep_keys)) or any(not k for k in rep_keys):
    errors.append("Sales Reps RepKey values are missing or not unique")
org_keys = {str(r.get("Rep", "")).strip().lower() for r in org_rows}
if set(rep_keys) != org_keys:
    errors.append("Sales Reps RepKey values do not match ACT_Org_Hierarchy RepKey values")
sales_rep_keys = {r.get("SalesRepKey") for r in sales_rows}
if not sales_rep_keys <= set(rep_keys):
    errors.append("Sales SalesRepKey values do not all match Sales Reps RepKey")

calendar_dates = {r["Date"] for r in calendar_rows}
if not calls_rows or len({r.get("CallKey") for r in calls_rows}) != len(calls_rows):
    errors.append("Calls CallKey values are missing or not unique")
for table_name, rows in (("Calls", calls_rows), ("Call Hours", call_hours_rows)):
    bad = [r.get("CallDate") for r in rows if str(r.get("CallDate", ""))[:10] not in calendar_dates]
    if bad:
        errors.append(f"{table_name} has CallDate values outside Calendar: {bad[:3]}")
if not call_hours_rows or len({r.get("CallMonth") for r in call_hours_rows}) < 2:
    errors.append("Call Hours must be aggregated by month and hour")
if sum(int(r["Calls"]) for r in calls_rows) != sum(int(r["Calls"]) for r in call_hours_rows):
    errors.append("Call Hours call total does not match Calls call total")

month_keys = [r.get("MonthKey") for r in login_monthly_rows]
if not month_keys or len(month_keys) != len(set(month_keys)):
    errors.append("Login Monthly MonthKey values are missing or not unique")
if not {r.get("LoginMonth") for r in logins_rows} <= set(month_keys):
    errors.append("Logins LoginMonth values do not all match Login Monthly MonthKey")
avg_hours = sum(float(r["HoursWorked"]) for r in logins_rows) / max(1, len(logins_rows))
latest_rows = [r for r in logins_rows if r.get("IsLatestDay")]
avg_latest = sum(float(r["HoursWorked"]) for r in latest_rows) / max(1, len(latest_rows))
if not (4 <= avg_hours <= 16):
    errors.append(f"2026 average login hours look wrong: {avg_hours:.2f}")
if not (4 <= avg_latest <= 16):
    errors.append(f"Latest-day average login hours look wrong: {avg_latest:.2f}")

expected_catalog_counts = {
    ("Garage", "Page"): 22, ("Garage", "Field"): 32, ("Garage", "Measure"): 1,
    ("Avaya", "Page"): 8, ("Avaya", "Measure"): 45,
}
actual_catalog_counts = dict(Counter((r.get("Source"), r.get("Kind")) for r in catalog_rows))
if len(catalog_rows) != 108 or actual_catalog_counts != expected_catalog_counts:
    errors.append(
        f"Report Catalog shape is wrong: {len(catalog_rows)} rows, {actual_catalog_counts}; "
        f"expected 108 rows, {expected_catalog_counts}"
    )
data_sources_rows = load_json("data_sources.json")
garage_source = next((r for r in data_sources_rows if r.get("Source") == "Garage"), {})
if "32 unique fields and 1 measure" not in str(garage_source.get("Notes", "")):
    errors.append("Garage source note does not match the 32-field/1-measure catalog")

# Report field refs.
report_cr714 = []
field_refs = set()
for path in REPORT.rglob("*.json"):
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    if "cr714_" in text:
        report_cr714.append(str(path.relative_to(REPORT)))
    if "33 field" in text:
        errors.append(f"report has stale catalog wording (33 fields) in {path.relative_to(REPORT)}")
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
report_entities = {entity for entity, _, _ in field_refs}
if "Sales Reps" in report_entities:
    errors.append("report still uses Sales Reps directly; use ACT_Org_Hierarchy for rep identity")
if "Login Monthly" in report_entities:
    errors.append("report still uses Login Monthly directly; use Logins so slicers filter the charts")
if "Call Hours" not in report_entities:
    errors.append("report is missing the Call Hours hourly chart")
if ("Logins", "Column", "LoginMonth") not in field_refs:
    errors.append("report monthly login charts do not use Logins[LoginMonth]")
report_text_all = "\n".join(p.read_text(encoding="utf-8").replace("\r\n", "\n") for p in REPORT.rglob("*.json"))
expected_catalog_text = "108 items (22 Garage pages, 32 fields, 1 measure, 8 Avaya pages, 45 measures)"
if expected_catalog_text not in report_text_all:
    errors.append("report page 15 does not state the 108-row catalog composition")

pages = json.loads((REPORT / "pages" / "pages.json").read_text(encoding="utf-8"))
if len(pages.get("pageOrder", [])) != 15:
    errors.append(f"expected 15 report pages, found {len(pages.get('pageOrder', []))}")

print(json.dumps({
    "tables": len(tables),
    "relationships": len(rel_pairs),
    "reportFieldRefs": len(field_refs),
    "pages": len(pages.get("pageOrder", [])),
    "catalogRows": len(catalog_rows),
    "avgHours2026": round(avg_hours, 2),
    "avgHoursLatestDay": round(avg_latest, 2),
    "rawPrefixLeaksInReport": report_cr714,
    "dataFolderParameter": data_folder_parameter,
    "localPathLeaks": local_path_hits,
    "errors": errors,
    "warnings": warnings,
}, indent=2))
raise SystemExit(1 if errors else 0)
