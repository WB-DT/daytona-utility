"""Compare Portal submit payload fields with Reporting Dataverse selects/readers (read-only analysis)."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
portal_core = (ROOT / "performance-review-core.v524.js").read_text(encoding="utf-8", errors="replace")
reporting = (ROOT / "PerformanceReviewReporting.html").read_text(encoding="utf-8", errors="replace")

# Fields explicitly assigned in the Portal submission payload (payload.x = ...).
assigned = set(re.findall(r"payload\.(cr714_[a-z0-9_]+|emailaddress)\s*=", portal_core))
# Fields in the initial payload object literal: cr714_xxx: val('...')
literal_block = re.search(r"const payload = \{([\s\S]*?)\n\s*\};", portal_core)
assigned |= set(re.findall(r"^\s*(cr714_[a-z0-9_]+|emailaddress)\s*:", literal_block.group(1), re.M)) if literal_block else set()
# Fields built through maps: cr714_xxx:'form-id'
mapped = set(re.findall(r"(cr714_[a-z0-9_]+)\s*:\s*'[^']+'", portal_core))
# KPI JSON fields created in a loop.
mapped.update(f"cr714_kpi{i}" for i in range(1, 9))

select_block = re.search(r"const REVIEW_BASE_SELECT[\s\S]*?const ROSTER_SELECT", reporting).group(0)
selected = set(re.findall(r"cr714_[a-z0-9_]+", select_block))
read_refs = set(re.findall(r"cr714_[a-z0-9_]+", reporting))

# Exclude fields only read from the roster/other tables from our review contract view.
context_fields = {
    "cr714_reviewtype", "cr714_reviewdate", "cr714_employeename", "cr714_employeeid",
    "cr714_jobtitle", "cr714_department", "cr714_managername", "cr714_seniormanagername",
    "cr714_tenure", "cr714_reviewperiodstart", "cr714_reviewername", "cr714_approvalstatus",
    "cr714_downloadedreviewcopy_name",
}
narrative_fields = {
    "cr714_overallrating", "cr714_attendancerating", "cr714_reviewercomments",
    "cr714_monthlyopportunities", "cr714_yearlyopportunities", "cr714_bestpractices",
    "cr714_smartplan", "cr714_actionplan", "cr714_employeevoiceeom", "cr714_extendedemployeevoice",
}
rating_fields = {
    "cr714_jobknowledgerating", "cr714_quantityofworkrating", "cr714_attendanceandpunctualityrating",
    "cr714_cooperationrating", "cr714_accountabilityrating", "cr714_initiativerating",
    "cr714_technologyrating", "cr714_dependabilityrating", "cr714_commitmentrating",
    "cr714_professionalismrating", "cr714_growthrating",
}
contract = (assigned | mapped) & (context_fields | narrative_fields | rating_fields | {f"cr714_kpi{i}" for i in range(1, 9)})

print("Portal review contract fields:", len(contract))
missing_select = sorted(contract - selected)
missing_read = sorted(contract - read_refs)
selected_extra = sorted(f for f in selected if f not in contract and f.startswith("cr714_"))
print("\nIn Portal payload but NOT in Reporting REVIEW_SELECTS:")
for f in missing_select:
    print(" -", f)
print("\nIn Portal payload but NOT referenced anywhere in Reporting:")
for f in missing_read:
    print(" -", f)
print("\nSelected by Reporting but not in this contract view:")
for f in selected_extra:
    print(" -", f)

# Portal period semantics extract.
print("\nPortal period semantics:")
for line in portal_core.splitlines():
    if "function previousPeriod" in line or "var period = selectedText('review-period')" in line or "block('Last month - ' + lastMonth" in line or "block('This month - ' + period" in line:
        print(" ", line.strip()[:220])
