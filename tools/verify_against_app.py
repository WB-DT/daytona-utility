"""Compare tools/act-fields.json with the fields ACTPrerelease.html requests."""

import json
import re
from pathlib import Path

html = Path("C:/Users/bleak/Downloads/ACTPrerelease.html").read_text(encoding="utf-8", errors="replace")
ours = json.loads(Path("tools/act-fields.json").read_text(encoding="utf-8"))["fields"]

start = html.index("const exportVerifiedFields=") + len("const exportVerifiedFields=")
depth = 0
end = start
for i in range(start, len(html)):
    if html[i] == "{":
        depth += 1
    elif html[i] == "}":
        depth -= 1
        if depth == 0:
            end = i + 1
            break
app = json.loads(html[start:end])

pairs = {
    "cr714_accountmanagementdatasets": "am",
    "cr714_cadencedatasets": "cadence",
    "cr714_prospectingdatasets": "prospecting",
    "cr714_louisebrowndatasets": "lb",
    "cr714_leads_2s": "lead",
}
problems = []
for entity, key in pairs.items():
    missing = [f for f in app[key] if f not in ours[entity]]
    if missing:
        problems.append(f"{entity}: absent from fixture {missing}")

match = re.search(r"sel='(cr714_dt_act_fctblid[^']*)'", html)
if match:
    fact = [f.strip() for f in match.group(1).split(",")]
    missing = [f for f in fact if f not in ours["cr714_dt_act_fctbls"]]
    if missing:
        problems.append(f"fact table: absent from fixture {missing}")
else:
    problems.append("fact table select not found")

emp = ["cr714_employeename", "cr714_managerassigned"]
for field in emp:
    if field not in ours["cr714_employeeinformation1s"]:
        problems.append(f"employee: absent from fixture {field}")

print("app field counts:", {k: len(v) for k, v in app.items()})
print("problems:", problems or "none")
raise SystemExit(1 if problems else 0)
