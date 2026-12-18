"""Check mock-data.json against the fields ACTPrerelease.html requests."""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mock_data_source import find_export, table_rows  # noqa: E402

OUT = Path("mock-data.json")
SPEC = json.loads(Path("tools/act-fields.json").read_text(encoding="utf-8"))
FIELDS = SPEC["fields"]
REP_FIELD = SPEC["repField"]
GUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

blob = OUT.read_text(encoding="utf-8")
data = json.loads(blob)
export_header, export_rows = table_rows(find_export())
problems = []

rep = data["meta"]["rep"]
for entity, fields in FIELDS.items():
    if entity not in data or "value" not in data[entity]:
        problems.append(f"{entity}: missing value list")
        continue
    rows = data[entity]["value"]
    if not rows:
        problems.append(f"{entity}: empty")
        continue
    for row in rows:
        missing = [f for f in fields if f not in row]
        if missing:
            problems.append(f"{entity}: missing {missing}")
            break
    id_field = fields[0]
    ids = [row[id_field] for row in rows]
    if len(set(ids)) != len(ids):
        problems.append(f"{entity}: duplicate ids")
    if not all(GUID.match(str(i)) for i in ids):
        problems.append(f"{entity}: id is not a GUID")
    if entity in REP_FIELD:
        if any(row.get("statecode") != 0 for row in rows):
            problems.append(f"{entity}: statecode is not 0")
        if any(row.get(REP_FIELD[entity]) != rep for row in rows):
            problems.append(f"{entity}: rep field does not match {rep}")
        if any(not row.get("cr714_accountnum") for row in rows):
            problems.append(f"{entity}: blank account number")

numbers = {row["cr714_accountnum"] for row in data["cr714_accountmanagementdatasets"]["value"]}
numbers |= {row["cr714_accountnum"] for row in data["cr714_cadencedatasets"]["value"]}
numbers |= {row["cr714_accountnum"] for row in data["cr714_prospectingdatasets"]["value"]}
numbers |= {row["cr714_accountnum"] for row in data["cr714_louisebrowndatasets"]["value"]}
numbers |= {row["cr714_accountnum"] for row in data["cr714_leads_2s"]["value"]}
for row in data["cr714_dt_act_fctbls"]["value"]:
    if row["cr714_accountnumber"] not in numbers:
        problems.append(f"timeline: unknown account {row['cr714_accountnumber']}")
    if not row["cr714_activitydate"]:
        problems.append("timeline: blank activity date")

# Real values from the export that must not appear in the output.
def column(name):
    if name not in export_header:
        return set()
    i = export_header.index(name)
    return {row[i] for row in export_rows if len(row) == len(export_header) and row[i]}

blob_lower = blob.lower()
leaks = []
for field in ("cr714_companyname", "cr714_d365accountname", "cr714_contactname"):
    for value in column(field):
        if len(value) > 3 and value in blob:
            leaks.append((field, value))
for value in column("cr714_primaryemail"):
    if "@" in value and value.lower() in blob_lower:
        leaks.append(("email", value))
for value in column("cr714_accountnumber"):
    if value and value in blob:
        leaks.append(("account", value))
if leaks:
    problems.append(f"real values left: {leaks[:10]}")

print("rep:", rep)
print("counts:", {k: len(v["value"]) for k, v in data.items() if isinstance(v, dict) and "value" in v})
print("actions:", sorted({r["cr714_action"] for r in data["cr714_accountmanagementdatasets"]["value"]}))
print("timeline dates:", min(r["cr714_activitydate"] for r in data["cr714_dt_act_fctbls"]["value"]),
      "to", max(r["cr714_activitydate"] for r in data["cr714_dt_act_fctbls"]["value"]))
print("problems:", problems or "none")
raise SystemExit(1 if problems else 0)
