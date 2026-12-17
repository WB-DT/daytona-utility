"""Build local test data for the ACT Reporting Suite (PBIP + HTML app).

Sources:
- ACT Employee HUB.pbix (pbixray): ACT Fact Table, CSW Calls, Logistics_Log,
  Leads Table, Employee Information. The sales tables in the HUB are live
  connections with an empty local cache, so 12-month sales are generated from
  the source schema and relationships and tied to the Action Tracker test
  accounts, reps, actions and statuses.
- Login Logout Reporting.pbix (pbixray): 2024-2026 login/logout rows.
- Excel examples: Table Examples.xlsx, MVGO Countsxlsx.xlsx, Prospecting Dataset.xlsx.

All output is local test data. No live service calls. No cr714_ names are
written to any front-end column or HTML field.
"""
from __future__ import annotations

import json
import math
import random
import re
import zipfile
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

import openpyxl
import pandas as pd
from pbixray import PBIXRay

ROOT = Path(__file__).resolve().parent.parent.parent
PBI = ROOT / "action-tracker-pbi"
DATA = PBI / "test-data"
HTML_OUT = ROOT / "release" / "reporting-suite" / "test-data.json"
EXTRACT = ROOT / "test-results" / "pbi-suite" / "extract"
HTML_OUT.parent.mkdir(parents=True, exist_ok=True)
EXTRACT.mkdir(parents=True, exist_ok=True)

TODAY = date(2026, 12, 17)
RNG = random.Random(20261217)


def clean(value):
    if value is None:
        return None
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    if value is pd.NaT:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def text(value, default=""):
    value = clean(value)
    if value is None:
        return default
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    s = str(value).strip()
    if s.lower() in {"<na>", "nan", "none", "nat", "null"}:
        return default
    return s


def num(value, default=0.0):
    try:
        if value is None or (isinstance(value, float) and math.isnan(value)):
            return default
        return float(value)
    except Exception:
        return default


def iso(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%Y-%m-%dT%H:%M:%S")
    return str(value)


def day(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%Y-%m-%d")
    return str(value)[:10]


def month_key(value):
    d = day(value)
    return d[:7] if d else None


def hhmm(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%H:%M")
    return str(value)[:5]


def dump(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def dump_pretty(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# 1. Action Tracker base data (existing synthetic test data)
# ---------------------------------------------------------------------------
facts = json.loads((DATA / "facts.json").read_text(encoding="utf-8"))
facts3 = json.loads((DATA / "facts_3month.json").read_text(encoding="utf-8"))
audits = json.loads((DATA / "audits.json").read_text(encoding="utf-8"))
audit_changes = json.loads((DATA / "audit_changes.json").read_text(encoding="utf-8"))
org = json.loads((DATA / "org.json").read_text(encoding="utf-8"))
org_by_rep = {row["Rep"]: row for row in org}
reps = [row["Rep"] for row in org]

mock = json.loads((ROOT / "mock-data.json").read_text(encoding="utf-8"))
account_names = {}
for key in ["cr714_accountmanagementdatasets", "cr714_cadencedatasets", "cr714_prospectingdatasets", "cr714_leads_2s", "cr714_louisebrowndatasets"]:
    for row in mock.get(key, {}).get("value", []):
        acct = row.get("cr714_accountnum")
        name = row.get("cr714_accountname") or row.get("cr714_company") or row.get("cr714_acctname")
        if acct and name:
            account_names[acct] = name
accounts = sorted({row["AccountNumber"] for row in facts})
for i, acct in enumerate(accounts, 1):
    account_names.setdefault(acct, f"Account {acct}")

# Latest action/status per account from the Action Tracker facts.
latest_fact = {}
for row in sorted(facts, key=lambda r: r["FactActivityDate"]):
    latest_fact[row["AccountNumber"]] = row
account_action = {a: latest_fact.get(a, {}).get("FactAction", "Follow Up") for a in accounts}
account_status = {}
for a in accounts:
    eff = latest_fact.get(a, {}).get("FactEffectiveAction") or ""
    account_status[a] = eff if eff else "No Action"
account_rep = {a: latest_fact.get(a, {}).get("AccountRep", reps[0]) for a in accounts}

# ---------------------------------------------------------------------------
# 2. Sales: 12-month synthetic fact + dimensions (source schema from HUB)
# ---------------------------------------------------------------------------
ITEM_GROUPS = [
    ("Office Supplies", ["Copy Paper", "Writing Tools", "Filing & Binders"]),
    ("Breakroom", ["Coffee & Tea", "Breakroom Supplies", "Snacks"]),
    ("Janitorial", ["Cleaning Chemicals", "Paper Towels", "Waste Bags"]),
    ("Technology", ["Toner & Ink", "Cables & Adapters", "Printers"]),
    ("Furniture", ["Task Chairs", "Desks & Tables", "Storage"]),
]
items = []
item_seq = 0
for group, names in ITEM_GROUPS:
    for name in names:
        item_seq += 1
        cost = round(RNG.uniform(4, 180), 2)
        price = round(cost * RNG.uniform(1.22, 1.55), 2)
        items.append({
            "Item ID": f"ITM-{1000 + item_seq}",
            "Item Name": name,
            "Item Group": group,
            "Unit Cost": cost,
            "Unit Price": price,
        })
item_by_id = {row["Item ID"]: row for row in items}

cities = [("Hartford", "CT", "06103"), ("New Haven", "CT", "06510"), ("Stamford", "CT", "06901"),
          ("Springfield", "MA", "01103"), ("Providence", "RI", "02903"), ("New York", "NY", "10001"),
          ("Newark", "NJ", "07102"), ("Albany", "NY", "12207"), ("Boston", "MA", "02108"), ("Worcester", "MA", "01608")]
customers = []
for i, acct in enumerate(accounts):
    city, state, zipc = cities[i % len(cities)]
    rep = account_rep[acct]
    org_row = org_by_rep.get(rep, {})
    customers.append({
        "Account Number": acct,
        "Account Name": account_names[acct],
        "Address": f"{100 + i * 7} {['Elm', 'Oak', 'Maple', 'Cedar', 'Pine'][i % 5]} Street",
        "City": city,
        "State": state,
        "Zip": zipc,
        "Phone": f"(555) {100 + i:03d}-{1000 + i * 13:04d}",
        "Email": f"orders@{re.sub(r'[^a-z0-9]+', '', account_names[acct].lower())[:18]}.example",
        "Classification": ["Key Account", "Growth", "Standard", "Standard"][i % 4],
        "Sales Rep": rep,
        "Rep Group": org_row.get("Department", "Sales"),
    })
customer_by_acct = {row["Account Number"]: row for row in customers}

sales_reps = []
for row in org:
    sales_reps.append({
        "Rep Name": row["Rep"],
        "Rep Group": row["Department"],
        "Manager": row["Manager"],
        "SR Manager": row["SR Manager"],
        "Department": row["Department"],
        "Status": "Active",
    })

# Calendar for the 12-month window.
sales_end = date(2026, 11, 30)
sales_start = date(2025, 12, 1)
calendar = []
d = sales_start
while d <= sales_end:
    calendar.append({
        "Date": d.isoformat(),
        "Year": d.year,
        "Month Number": d.month,
        "Month Name": d.strftime("%b %Y"),
        "Month Key": d.strftime("%Y-%m"),
        "Quarter": f"Q{(d.month - 1) // 3 + 1} {d.year}",
        "Month Sort": d.year * 100 + d.month,
    })
    d += timedelta(days=1)

delivery_modes = ["Route Delivery", "Will Call", "Direct Ship", "Courier"]
routes = [f"Route {i:02d}" for i in range(1, 9)]
sales_rows = []
order_seq = 0
# 170 rows per month, deterministic. Each row is an invoice line.
# Use 12 full calendar months: Dec 2025 through Nov 2026.
for m in range(12):
    y = 2025 + (11 + m) // 12
    mo = (11 + m) % 12 + 1
    first = date(y, mo, 1)
    last = (date(y + (mo == 12), (mo % 12) + 1, 1) - timedelta(days=1))
    if first < sales_start:
        first = sales_start
    if last > sales_end:
        last = sales_end
    days = (last - first).days + 1
    # Seasonality factor is kept in the generator seed; 170 invoice lines per full month.
    row_count = 170
    for _ in range(row_count):
        acct = RNG.choice(accounts)
        cust = customer_by_acct[acct]
        rep = cust["Sales Rep"]
        item = RNG.choice(items)
        qty = RNG.choice([1, 1, 2, 2, 3, 4, 5, 8, 10, 12, 20, 25])
        unit_price = item["Unit Price"] * RNG.uniform(0.94, 1.06)
        sales_amt = round(qty * unit_price, 2)
        gp = round(sales_amt * RNG.uniform(0.22, 0.38), 2)
        inv_date = first + timedelta(days=RNG.randrange(days))
        order_seq += 1
        sales_rows.append({
            "InvoiceDate": inv_date.isoformat(),
            "InvoiceMonth": inv_date.strftime("%Y-%m"),
            "OrderAccount": acct,
            "ItemID": item["Item ID"],
            "SalesRep": rep,
            "Action": account_action[acct],
            "Status": account_status[acct],
            "DeliveryMode": RNG.choice(delivery_modes),
            "Route": RNG.choice(routes),
            "DeliveryAddress": f"{cust['Address']}, {cust['City']}, {cust['State']} {cust['Zip']}",
            "Sales": sales_amt,
            "GrossProfit": gp,
            "MarginPct": round(gp / sales_amt, 4) if sales_amt else 0,
        })
sales_rows.sort(key=lambda r: (r["InvoiceDate"], r["OrderAccount"], r["ItemID"]))
for i, row in enumerate(sales_rows, 1):
    row["OrderNumber"] = f"SO-{100000 + i}"

dump(DATA / "sales.json", sales_rows)
dump(DATA / "customers.json", customers)
dump(DATA / "sales_reps.json", sales_reps)
dump(DATA / "items.json", items)
dump(DATA / "calendar.json", calendar)

# ---------------------------------------------------------------------------
# 3. Login / Logout (Login Logout Reporting.pbix)
# ---------------------------------------------------------------------------
login_model = PBIXRay(str(ROOT / "Login Logout Reporting.pbix"))
login_frames = []
for year, table in [(2024, "2024"), (2025, "2025"), (2026, "2026")]:
    df = login_model.get_table(table)
    for _, r in df.iterrows():
        agent = text(r.get("Agent Name"))
        if not agent:
            continue
        logout_date = clean(r.get("Logout Date"))
        if logout_date is None:
            continue
        hours = None
        # Prefer the time-typed Hours Worked column. In 2026 Worked Hours26 is an
        # Excel day fraction (0.375 = 9 hours), so convert fractions to hours.
        for col in ["Hours Worked", "Worked Hours", "Worked Hours25", "Worked Hours26"]:
            if col in df.columns:
                v = clean(r.get(col))
                if v is not None:
                    if isinstance(v, (pd.Timestamp, datetime)):
                        hours = v.hour + v.minute / 60 + v.second / 3600
                    else:
                        try:
                            hours = float(v)
                            if 0 < hours < 1:
                                hours *= 24
                        except Exception:
                            hours = None
                    if hours is not None:
                        break
        if hours is None:
            lt = clean(r.get("Login Time"))
            lo = clean(r.get("Logout Time"))
            if isinstance(lt, (pd.Timestamp, datetime)) and isinstance(lo, (pd.Timestamp, datetime)):
                hours = (lo - lt).total_seconds() / 3600
        shift = text(r.get("Short/EXT Shift"), "Regular")
        login_frames.append({
            "LoginDate": day(logout_date),
            "LoginMonth": month_key(logout_date),
            "Year": year,
            "AgentName": agent,
            "LoginTime": hhmm(r.get("Login Time")),
            "LogoutTime": hhmm(r.get("Logout Time")),
            "HoursWorked": round(num(hours), 2),
            "ShiftFlag": shift,
        })
latest_login_date = max(r["LoginDate"] for r in login_frames if r["Year"] == 2026)
logins_2026 = [r for r in login_frames if r["Year"] == 2026]
for r in logins_2026:
    r["IsLatestDay"] = r["LoginDate"] == latest_login_date
logins_2026.sort(key=lambda r: (r["LoginDate"], r["AgentName"]), reverse=True)
dump(DATA / "logins.json", logins_2026)

login_monthly = []
for (ym, year), group in pd.DataFrame(login_frames).groupby(["LoginMonth", "Year"]):
    g = group.to_dict("records")
    login_monthly.append({
        "MonthKey": ym,
        "MonthName": datetime.strptime(ym, "%Y-%m").strftime("%b %Y"),
        "Year": int(year),
        "MonthNumber": int(ym[5:7]),
        "Logins": len(g),
        "Agents": len({x["AgentName"] for x in g}),
        "AvgHours": round(sum(x["HoursWorked"] for x in g) / max(1, len(g)), 2),
        "ShortShifts": sum(1 for x in g if x["ShiftFlag"] == "Short"),
        "ExtendedShifts": sum(1 for x in g if x["ShiftFlag"] == "Extended"),
    })
login_monthly.sort(key=lambda r: r["MonthKey"])
dump(DATA / "login_monthly.json", login_monthly)

# ---------------------------------------------------------------------------
# 4. Calls (ACT Employee HUB.pbix -> CSW Calls)
# ---------------------------------------------------------------------------
hub = PBIXRay(str(ROOT / "ACT Employee HUB.pbix"))
calls_raw = hub.get_table(
    "CSW Calls - 2025 Thru Current",
    columns=["StartTime", "CallDirection", "CallResult", "CallSource", "WbmCallType", "CallDurationMinutes", "DurationSecs", "RingTimeSecs", "WrapUpTimeSecs", "OwnerName", "AccountName"],
)
calls_raw = calls_raw[calls_raw["StartTime"].notna()].copy()
calls_raw["StartTime"] = pd.to_datetime(calls_raw["StartTime"], errors="coerce")
calls_raw = calls_raw[calls_raw["StartTime"] >= pd.Timestamp("2026-01-01")]
calls_raw["CallMonth"] = calls_raw["StartTime"].dt.strftime("%Y-%m")
calls_raw["CallHour"] = calls_raw["StartTime"].dt.hour
calls_raw["RepName"] = calls_raw["OwnerName"].fillna("Unassigned").astype(str)
calls_raw["Direction"] = calls_raw["CallDirection"].fillna("Unknown").astype(str)
calls_raw["Result"] = calls_raw["CallResult"].fillna("Unknown").astype(str)
calls_raw["CallType"] = calls_raw["WbmCallType"].fillna("Unclassified").astype(str)
calls_raw["CallSource"] = calls_raw["CallSource"].fillna("Unknown").astype(str)
calls_raw["DurationMinutes"] = pd.to_numeric(calls_raw["CallDurationMinutes"], errors="coerce").fillna(0)
calls_raw["RingSeconds"] = pd.to_numeric(calls_raw["RingTimeSecs"], errors="coerce").fillna(0)
calls_raw["WrapSeconds"] = pd.to_numeric(calls_raw["WrapUpTimeSecs"], errors="coerce").fillna(0)
calls_raw["Calls"] = 1
calls_by_type_raw = calls_raw.groupby(["WbmCallType"], as_index=False).agg(Calls=("Calls", "sum"))
calls_by_type_raw["WbmCallType"] = calls_by_type_raw["WbmCallType"].fillna("Unclassified").astype(str)
calls_agg = calls_raw.groupby(["CallMonth", "RepName", "Direction", "Result"], as_index=False).agg(
    Calls=("Calls", "sum"), DurationMinutes=("DurationMinutes", "sum"), RingSeconds=("RingSeconds", "sum"), WrapSeconds=("WrapSeconds", "sum")
)
calls_agg["DurationMinutes"] = calls_agg["DurationMinutes"].round(2)
calls_agg["RingSeconds"] = calls_agg["RingSeconds"].round(0)
calls_agg["WrapSeconds"] = calls_agg["WrapSeconds"].round(0)
calls_rows = calls_agg.to_dict("records")
calls_rows.sort(key=lambda r: (r["CallMonth"], r["RepName"], r["Direction"], r["Result"]))
dump(DATA / "calls.json", calls_rows)
calls_hour_raw = calls_raw.groupby(["CallHour"], as_index=False).agg(Calls=("Calls", "sum"), DurationMinutes=("DurationMinutes", "sum"))
calls_hour_raw["DurationMinutes"] = calls_hour_raw["DurationMinutes"].round(2)
call_hours = calls_hour_raw.to_dict("records")
call_hours.sort(key=lambda r: r["CallHour"])
dump(DATA / "call_hours.json", call_hours)

# ---------------------------------------------------------------------------
# 5. Logistics (ACT Employee HUB.pbix -> Logistics_Log)
# ---------------------------------------------------------------------------
log_raw = hub.get_table(
    "Logistics_Log",
    columns=["LogDate", "Rep", "AccountNumber", "Status", "IssueType", "Process", "Warehouse", "StartTime", "CompletionTime", "CoachingOpp", "Description", "SalesOrderNumber"],
)
log_raw["LogDate"] = pd.to_datetime(log_raw["LogDate"], errors="coerce")
log_raw = log_raw[log_raw["LogDate"].notna()].copy()
log_raw["CompletionHours"] = (pd.to_datetime(log_raw["CompletionTime"], errors="coerce") - pd.to_datetime(log_raw["StartTime"], errors="coerce")).dt.total_seconds() / 3600
log_raw["CompletionHours"] = log_raw["CompletionHours"].clip(lower=0, upper=24 * 30).fillna(0).round(2)
log_raw = log_raw.sort_values("LogDate", ascending=False).head(2000)
logistics_rows = []
for _, r in log_raw.iterrows():
    logistics_rows.append({
        "LogDate": day(r["LogDate"]),
        "LogMonth": month_key(r["LogDate"]),
        "Rep": text(r.get("Rep"), "Unassigned"),
        "AccountNumber": text(r.get("AccountNumber")),
        "Status": text(r.get("Status"), "Unknown"),
        "IssueType": text(r.get("IssueType"), "Unspecified"),
        "Process": text(r.get("Process"), "Unspecified"),
        "Warehouse": text(r.get("Warehouse"), "Unassigned"),
        "CompletionHours": num(r.get("CompletionHours")),
        "CoachingOpp": text(r.get("CoachingOpp"), "No"),
        "Description": text(r.get("Description"))[:400],
        "SalesOrderNumber": text(r.get("SalesOrderNumber")),
    })
dump(DATA / "logistics.json", logistics_rows)

# ---------------------------------------------------------------------------
# 6. Leads (ACT Employee HUB.pbix -> Leads Table)
# ---------------------------------------------------------------------------
leads_raw = hub.get_table(
    "Leads Table",
    columns=["UploadDate", "AccountNum", "AccountName", "AssignedRep", "Action", "Region", "cr714_quote", "cr714_largeopp", "cr714_convertedtoaccount", "Follow Up", "LeadNotes"],
)
leads_agg = leads_raw.copy()
for src, dst in [("cr714_quote", "Quote"), ("cr714_largeopp", "LargeOpp"), ("cr714_convertedtoaccount", "Converted")]:
    leads_agg[dst] = leads_agg[src].fillna(False).astype(bool)
leads_agg["UploadDate"] = pd.to_datetime(leads_agg["UploadDate"], errors="coerce").dt.strftime("%Y-%m-%d").fillna("2026-08-10")
leads_agg["AssignedRep"] = leads_agg["AssignedRep"].fillna("Unassigned").astype(str)
leads_agg["Action"] = leads_agg["Action"].fillna("Lead").astype(str)
leads_agg["Region"] = leads_agg["Region"].fillna("Unassigned").astype(str)
leads_agg["Leads"] = 1
leads_summary = leads_agg.groupby(["UploadDate", "AssignedRep", "Action", "Region", "Quote", "LargeOpp", "Converted"], as_index=False).agg(Leads=("Leads", "sum"))
leads_rows = leads_summary.to_dict("records")
leads_rows.sort(key=lambda r: (r["UploadDate"], r["AssignedRep"]))
dump(DATA / "leads.json", leads_rows)
leads_recent = []
for _, r in leads_raw.sort_values("AccountName").head(40).iterrows():
    leads_recent.append({
        "AccountNumber": text(r.get("AccountNum")),
        "AccountName": text(r.get("AccountName")),
        "AssignedRep": text(r.get("AssignedRep"), "Unassigned"),
        "Action": text(r.get("Action"), "Lead"),
        "Quote": bool(r.get("cr714_quote")) if pd.notna(r.get("cr714_quote")) else False,
        "LargeOpp": bool(r.get("cr714_largeopp")) if pd.notna(r.get("cr714_largeopp")) else False,
        "Converted": bool(r.get("cr714_convertedtoaccount")) if pd.notna(r.get("cr714_convertedtoaccount")) else False,
        "LeadNotes": text(r.get("LeadNotes"))[:240],
    })

# ---------------------------------------------------------------------------
# 7. Employees (ACT Employee HUB.pbix -> Employee Information)
# ---------------------------------------------------------------------------
emp_raw = hub.get_table(
    "Employee Information",
    columns=["Name", "Rep Name", "Status", "Manager Assigned", "SR Manager", "Department", "Title", "Shift Selection", "Break Selection", "Supervisors", "Backup CSR", "Email Address", "Phone Extension", "Start Date", "Location", "City of Residence"],
)
employees = []
for _, r in emp_raw.iterrows():
    employees.append({
        "Employee Name": text(r.get("Name"), "Unassigned"),
        "Login Name": text(r.get("Rep Name")),
        "Status": text(r.get("Status"), "Unknown"),
        "Manager": text(r.get("Manager Assigned"), "Unassigned"),
        "SR Manager": text(r.get("SR Manager"), "Unassigned"),
        "Department": text(r.get("Department"), "Unassigned"),
        "Title": text(r.get("Title"), "Unassigned"),
        "Shift": text(r.get("Shift Selection"), "Unassigned"),
        "Break": text(r.get("Break Selection"), "Unassigned"),
        "Supervisors": text(r.get("Supervisors"), "Unassigned"),
        "Backup CSR": text(r.get("Backup CSR"), "Unassigned"),
        "Email": text(r.get("Email Address")),
        "Phone Extension": text(r.get("Phone Extension")),
        "Start Date": day(r.get("Start Date")),
        "Location": text(r.get("Location"), "Unassigned"),
        "City": text(r.get("City of Residence"), "Unassigned"),
    })
dump(DATA / "employees.json", employees)

# ---------------------------------------------------------------------------
# 8. Excel examples: Time Off, Approvals, Performance Reviews, MVGO, Prospecting
# ---------------------------------------------------------------------------
def read_sheet(file_name: str, sheet: str, limit: int | None = None):
    wb = openpyxl.load_workbook(ROOT / file_name, read_only=True, data_only=True)
    ws = wb[sheet]
    it = ws.iter_rows(values_only=True)
    headers = [str(h) if h is not None else "" for h in next(it)]
    rows = []
    for i, row in enumerate(it):
        if limit is not None and i >= limit:
            break
        rows.append({headers[j]: (row[j] if j < len(row) else None) for j in range(len(headers))})
    wb.close()
    return rows


# Time Off (most recent 2,000 rows by createdon).
timeoff_raw = read_sheet("Table Examples.xlsx", "Time Off Table")
timeoff_raw.sort(key=lambda r: str(r.get("createdon") or ""), reverse=True)
timeoff_rows = []
for r in timeoff_raw[:2000]:
    timeoff_rows.append({
        "RequestID": text(r.get("cr714_id")),
        "CreatedOn": iso(r.get("createdon")),
        "StartTime": iso(r.get("cr714_starttime")),
        "CompletionTime": iso(r.get("cr714_completiontime")),
        "EmployeeName": text(r.get("cr714_name"), "Unassigned"),
        "Email": text(r.get("cr714_email")),
        "Department": text(r.get("cr714_department"), "Unassigned"),
        "LeaveType": text(r.get("cr714_leavetype"), "Unspecified"),
        "PTOHours": num(r.get("cr714_ptohoursrequested")),
        "RequestDates": text(r.get("cr714_requestdates")),
        "ManagerApproval": text(r.get("cr714_managerapproval"), "Pending"),
        "ApprovalNotes": text(r.get("cr714_approvalnotes")),
        "Completed": text(r.get("cr714_completed")),
        "Occurrence": text(r.get("cr714_occurrence")),
        "RequestNotes": text(r.get("cr714_requestnotes"))[:300],
    })
dump(DATA / "time_off.json", timeoff_rows)

# Approvals (all 89 rows).
approvals_raw = read_sheet("Table Examples.xlsx", "Approvals Table")
approvals = []
for r in approvals_raw:
    approvals.append({
        "ApprovalID": text(r.get("msdyn_flow_approvalid")),
        "CreatedOn": iso(r.get("createdon")),
        "CompletedOn": iso(r.get("msdyn_flow_approval_completedon")),
        "Status": text(r.get("statuscodename"), "Unknown"),
        "Result": text(r.get("msdyn_flow_approval_result"), "Pending"),
        "Priority": text(r.get("msdyn_flow_approval_priorityname"), "Normal"),
        "RequestType": text(r.get("msdyn_flow_approval_requesttypename"), "Basic"),
        "OwnerName": text(r.get("owneridname"), "Unassigned"),
        "RepName": text(r.get("Rep Name Parsed"), "Unassigned"),
        "ApprovalStatus": text(r.get("Approval Status Parsed"), "Unknown"),
        "Details": text(r.get("msdyn_flow_approval_details"))[:300],
    })
dump(DATA / "approvals.json", approvals)

# Performance Reviews (all 25 rows).
reviews_raw = read_sheet("Table Examples.xlsx", "Performance Review Table")
reviews = []
for r in reviews_raw:
    reviews.append({
        "EmployeeName": text(r.get("cr714_employeename"), "Unassigned"),
        "ReviewDate": day(r.get("cr714_reviewdate")),
        "ReviewType": text(r.get("cr714_reviewtype")),
        "Department": text(r.get("cr714_department"), "Unassigned"),
        "JobTitle": text(r.get("cr714_jobtitle"), "Unassigned"),
        "Manager": text(r.get("cr714_managername"), "Unassigned"),
        "OverallRating": text(r.get("cr714_overallrating"), "Not rated"),
        "OutboundCalls": num(r.get("cr714_outboundcalls")),
        "YearlyOpportunities": num(r.get("cr714_yearlyopportunities")),
        "MonthlyOpportunities": num(r.get("cr714_monthlyopportunities")),
        "ActionPlan": text(r.get("cr714_actionplan"))[:300],
        "ApprovalStatus": text(r.get("cr714_approvalstatus"), "Unknown"),
        "ReviewerComments": text(r.get("cr714_reviewercomments"))[:300],
        "FinalSummary": text(r.get("cr714_finalsummary"))[:300],
    })
dump(DATA / "performance_reviews.json", reviews)

# MVGO Manual Requests (most recent 1,500 rows).
mvgo_raw = read_sheet("MVGO Countsxlsx.xlsx", "Manual Requests")
mvgo_raw.sort(key=lambda r: str(r.get("createdon") or ""), reverse=True)
mvgo_rows = []
for r in mvgo_raw[:1500]:
    mvgo_rows.append({
        "RequestDate": iso(r.get("createdon")),
        "EmployeeName": text(r.get("cr714_name"), "Unassigned"),
        "Company": text(r.get("cr714_companyname"), "Unassigned"),
        "AccountNumber": text(r.get("cr714_customeraccountnumber")),
        "RequestedAction": text(r.get("cr714_requestedaction"), "Unspecified"),
        "CategoryOpportunity": text(r.get("cr714_categoryopportunitycatalog")).replace("\n", ", "),
        "Concern": text(r.get("cr714_concern"), "Unspecified"),
        "Status": text(r.get("statuscodename"), "Unknown"),
        "StartTime": iso(r.get("cr714_starttime")),
        "CompletionTime": iso(r.get("cr714_completiontime")),
        "Notes": text(r.get("cr714_callinstructionsnotes"))[:300],
    })
dump(DATA / "mvgo_requests.json", mvgo_rows)

# Prospecting (most recent 1,000 rows by createdon).
pros_raw = read_sheet("Prospecting Dataset.xlsx", "cr714_prospectingdataset")
pros_raw.sort(key=lambda r: str(r.get("createdon") or ""), reverse=True)
pros_rows = []
for r in pros_raw[:1000]:
    pros_rows.append({
        "CreatedOn": iso(r.get("createdon")),
        "AccountNumber": text(r.get("cr714_accountnum")),
        "AccountName": text(r.get("cr714_acctname"), "Unassigned"),
        "Rep": text(r.get("cr714_accountrep"), "Unassigned"),
        "Action": text(r.get("cr714_action"), "No Action"),
        "ActionMessage": text(r.get("cr714_actionmessage"))[:240],
        "HelpStatus": text(r.get("cr714_helpstatus"), "Unknown"),
        "RecordStatus": text(r.get("cr714_recordstatus"), "Unknown"),
        "FollowUp": day(r.get("cr714_followup")),
        "Team": text(r.get("cr714_team"), "Unassigned"),
        "Classification": text(r.get("cr714_classification"), "Unassigned"),
        "Email": text(r.get("cr714_email_latest")),
        "Phone": text(r.get("cr714_phone")),
    })
dump(DATA / "prospecting.json", pros_rows)

# Data sources catalog.
sources = [
    {"Source": "Action Tracker", "File": "Action Tracker.pbix", "Table": "ACT Fact Table / Audit Log / Org", "Rows": 158, "Columns": 14, "Refresh": "Daily", "Notes": "Existing Action Tracker test data; actions, audits, org hierarchy."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "ACT Fact Table", "Rows": 347699, "Columns": 75, "Refresh": "Daily", "Notes": "Full ACT fact table. Local extract keeps the Action Tracker test slice."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "CSW Calls - 2025 Thru Current", "Rows": 2351947, "Columns": 40, "Refresh": "Daily", "Notes": "Call detail. Aggregated to month, rep, direction, result, type and hour."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Logistics_Log", "Rows": 27607, "Columns": 44, "Refresh": "Daily", "Notes": "Logistics issues and coaching. Recent 2,000 rows kept locally."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Leads Table", "Rows": 9184, "Columns": 23, "Refresh": "Daily", "Notes": "Leads with quote, large opportunity and conversion flags."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Employee Information", "Rows": 568, "Columns": 73, "Refresh": "Daily", "Notes": "Employee, manager, SR manager, department and shift fields."},
    {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "FactInvoice_logicapplied", "Rows": 0, "Columns": 7, "Refresh": "Live connection", "Notes": "Sales table is a live connection with no local cache. 12-month local test sales use the same schema and relationships."},
    {"Source": "Garage", "File": "Garage.pbix", "Table": "Sales report (live connection)", "Rows": 0, "Columns": 0, "Refresh": "Live connection", "Notes": "22 sales pages. Field catalog ingested: InvoiceDate, OrderAccount, Sales, GP, ItemID, Item Group, Rep, Route, Branch."},
    {"Source": "Avaya", "File": "Avaya Phone Call Details.pbix", "Table": "Avaya Details / Call Details / Rep Details", "Rows": 0, "Columns": 54, "Refresh": "Daily", "Notes": "8 call pages and 45 measures ingested. Local call data comes from CSW Calls in the HUB."},
    {"Source": "Login Logout", "File": "Login Logout Reporting.pbix", "Table": "2024 / 2025 / 2026", "Rows": 103290, "Columns": 10, "Refresh": "Daily", "Notes": "Login and logout times, hours worked, short/extended shift flags. Latest day in local data: 2026-07-29."},
    {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Time Off Table", "Rows": 10256, "Columns": 54, "Refresh": "Weekly", "Notes": "Recent 2,000 time-off requests kept locally."},
    {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Approvals Table", "Rows": 89, "Columns": 99, "Refresh": "Weekly", "Notes": "All approval rows kept locally."},
    {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Performance Review Table", "Rows": 25, "Columns": 95, "Refresh": "Quarterly", "Notes": "All performance review rows kept locally."},
    {"Source": "Excel examples", "File": "MVGO Countsxlsx.xlsx", "Table": "Manual Requests", "Rows": 16632, "Columns": 53, "Refresh": "Weekly", "Notes": "Recent 1,500 MVGO manual requests kept locally."},
    {"Source": "Excel examples", "File": "Prospecting Dataset.xlsx", "Table": "Prospecting Dataset", "Rows": 4584, "Columns": 61, "Refresh": "Weekly", "Notes": "Recent 1,000 prospecting rows kept locally."},
    {"Source": "Excel examples", "File": "Daytona Lists Example Datasets from Live.xlsx", "Table": "Account Management / Cadence / Prospecting / Logistics / Employee Info", "Rows": 114802, "Columns": 185, "Refresh": "Reference", "Notes": "Field examples used to normalize names and confirm source columns."},
    {"Source": "Excel examples", "File": "Louise Brown Dataset.xlsx", "Table": "Louise Brown Dataset", "Rows": 92917, "Columns": 23, "Refresh": "Reference", "Notes": "Field examples used to normalize names and confirm source columns."},
]
dump(DATA / "data_sources.json", sources)

# ---------------------------------------------------------------------------
# 9. HTML app data (aggregated, compact)
# ---------------------------------------------------------------------------
def group_sum(rows, keys, measures):
    out = {}
    for r in rows:
        k = tuple(r.get(x) for x in keys)
        if k not in out:
            out[k] = {x: r.get(x) for x in keys}
            for m in measures:
                out[k][m] = 0.0
        for m in measures:
            out[k][m] += num(r.get(m))
    return list(out.values())


def sort_desc(rows, key):
    return sorted(rows, key=lambda r: num(r.get(key)), reverse=True)


# Actions summary from existing Action Tracker data.
def compute_actions():
    fact_ids = {f["FactRecordID"] for f in facts}
    audit_by_fact = defaultdict(list)
    for a in audits:
        audit_by_fact[a["FactRecordID"]].append(a)
    changes_by_fact = defaultdict(list)
    for c in audit_changes:
        changes_by_fact[c["FactRecordID"]].append(c)
    total = len(facts)
    with_audit = sum(1 for f in facts if audit_by_fact.get(f["FactRecordID"]))
    with_finish = sum(1 for f in facts if (f.get("FactEffectiveAction") or "").strip())
    avg_days = []
    for f in facts:
        rows = audit_by_fact.get(f["FactRecordID"])
        if rows:
            dates = sorted(r["createdon"] for r in rows)
            d0 = datetime.fromisoformat(dates[0].replace("Z", "+00:00"))
            d1 = datetime.fromisoformat(dates[-1].replace("Z", "+00:00"))
            avg_days.append((d1.date() - d0.date()).days)
    audit_rows = len(audits)
    matched = sum(1 for a in audits if a["FactRecordID"] in fact_ids)
    upcoming = len(facts3)
    upcoming_with = sum(1 for f in facts3 if audit_by_fact.get(f["FactRecordID"]))
    by_dept = defaultdict(lambda: {"total": 0, "audited": 0, "finish": 0})
    by_type = defaultdict(lambda: {"total": 0, "audited": 0})
    by_rep = defaultdict(lambda: {"total": 0, "audited": 0, "finish": 0, "upcoming": 0, "days": []})
    for f in facts:
        org_row = org_by_rep.get(f["AccountRep"], {})
        dept = org_row.get("Department", "Unassigned")
        rep = f["AccountRep"]
        audited = bool(audit_by_fact.get(f["FactRecordID"]))
        finish = bool((f.get("FactEffectiveAction") or "").strip())
        by_dept[dept]["total"] += 1
        by_dept[dept]["audited"] += int(audited)
        by_dept[dept]["finish"] += int(finish)
        by_type[f["ActivityType"]]["total"] += 1
        by_type[f["ActivityType"]]["audited"] += int(audited)
        by_rep[rep]["total"] += 1
        by_rep[rep]["audited"] += int(audited)
        by_rep[rep]["finish"] += int(finish)
        rows = audit_by_fact.get(f["FactRecordID"])
        if rows:
            dates = sorted(r["createdon"] for r in rows)
            d0 = datetime.fromisoformat(dates[0].replace("Z", "+00:00"))
            d1 = datetime.fromisoformat(dates[-1].replace("Z", "+00:00"))
            by_rep[rep]["days"].append((d1.date() - d0.date()).days)
    for f in facts3:
        by_rep[f["AccountRep"]]["upcoming"] += 1
    rep_rows = []
    for rep, v in by_rep.items():
        org_row = org_by_rep.get(rep, {})
        rep_rows.append({
            "Rep": rep, "Department": org_row.get("Department", "Unassigned"),
            "Manager": org_row.get("Manager", "Unassigned"), "SRManager": org_row.get("SR Manager", "Unassigned"),
            "Total": v["total"], "Audited": v["audited"], "Finish": v["finish"], "Upcoming": v["upcoming"],
            "AuditCoverage": round(v["audited"] / v["total"], 4) if v["total"] else 0,
            "FinishCoverage": round(v["finish"] / v["total"], 4) if v["total"] else 0,
            "AvgDays": round(sum(v["days"]) / len(v["days"]), 1) if v["days"] else 0,
        })
    rep_rows.sort(key=lambda r: r["Total"], reverse=True)
    field_labels = {"cr714_action": "Action", "cr714_actionfromnotetag": "Action Tag", "cr714_effectiveaction": "Effective Action"}
    field_counts = Counter(field_labels.get(c["Field"], c["Field"]) for c in audit_changes)
    upcoming_months = Counter(f["HorizonMonth"] for f in facts3)
    return {
        "total": total, "withAudit": with_audit, "withoutAudit": total - with_audit,
        "auditCoverage": round(with_audit / total, 4), "withFinish": with_finish,
        "finishCoverage": round(with_finish / total, 4), "avgDays": round(sum(avg_days) / len(avg_days), 1) if avg_days else 0,
        "activeReps": len(by_rep), "avgPerRep": round(total / len(by_rep), 1) if by_rep else 0,
        "auditRows": audit_rows, "matched": matched, "missing": audit_rows - matched,
        "matchRate": round(matched / audit_rows, 4) if audit_rows else 0,
        "changeEvents": len(audit_changes), "changedActions": len({c["FactRecordID"] for c in audit_changes}),
        "upcoming": upcoming, "upcomingWithAudit": upcoming_with, "upcomingWithoutAudit": upcoming - upcoming_with,
        "upcomingCoverage": round(upcoming_with / upcoming, 4) if upcoming else 0,
        "upcomingShare": round(upcoming / total, 4) if total else 0,
        "byDept": [{"name": k, "total": v["total"], "audited": v["audited"], "finish": v["finish"], "coverage": round(v["audited"] / v["total"], 4) if v["total"] else 0} for k, v in sorted(by_dept.items(), key=lambda kv: -kv[1]["total"])],
        "byType": [{"name": k, "total": v["total"], "audited": v["audited"], "coverage": round(v["audited"] / v["total"], 4) if v["total"] else 0} for k, v in sorted(by_type.items(), key=lambda kv: -kv[1]["total"])],
        "byRep": rep_rows,
        "fields": [{"name": k, "count": v} for k, v in field_counts.most_common()],
        "upcomingMonths": [{"name": k, "count": v} for k, v in sorted(upcoming_months.items())],
    }


actions = compute_actions()

# Sales aggregates.
sales_total = sum(r["Sales"] for r in sales_rows)
sales_gp = sum(r["GrossProfit"] for r in sales_rows)
sales_orders = len(sales_rows)
sales_accounts = len({r["OrderAccount"] for r in sales_rows})
sales_summary = {
    "sales": round(sales_total, 2), "gp": round(sales_gp, 2), "margin": round(sales_gp / sales_total, 4) if sales_total else 0,
    "orders": sales_orders, "accounts": sales_accounts, "avgOrder": round(sales_total / sales_orders, 2) if sales_orders else 0,
    "windowStart": sales_start.isoformat(), "windowEnd": sales_end.isoformat(),
    "reps": len({r["SalesRep"] for r in sales_rows}), "items": len({r["ItemID"] for r in sales_rows}),
}
sales_monthly = []
for r in sorted(group_sum(sales_rows, ["InvoiceMonth"], ["Sales", "GrossProfit"]), key=lambda x: x["InvoiceMonth"]):
    sales_monthly.append({"month": r["InvoiceMonth"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0, "orders": sum(1 for x in sales_rows if x["InvoiceMonth"] == r["InvoiceMonth"])})
sales_by_rep = []
for r in sort_desc(group_sum(sales_rows, ["SalesRep"], ["Sales", "GrossProfit"]), "Sales"):
    org_row = org_by_rep.get(r["SalesRep"], {})
    sales_by_rep.append({"rep": r["SalesRep"], "group": org_row.get("Department", "Sales"), "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0, "orders": sum(1 for x in sales_rows if x["SalesRep"] == r["SalesRep"]), "accounts": len({x["OrderAccount"] for x in sales_rows if x["SalesRep"] == r["SalesRep"]})})
sales_enriched = []
for r in sales_rows:
    item = item_by_id.get(r["ItemID"], {})
    sales_enriched.append({**r, "ItemName": item.get("Item Name"), "ItemGroup": item.get("Item Group")})
sales_by_item = []
for r in sort_desc(group_sum(sales_enriched, ["ItemGroup"], ["Sales", "GrossProfit"]), "Sales"):
    sales_by_item.append({"group": r["ItemGroup"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0})
sales_by_action = []
for r in sort_desc(group_sum(sales_rows, ["Action"], ["Sales", "GrossProfit"]), "Sales"):
    sales_by_action.append({"action": r["Action"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0, "orders": sum(1 for x in sales_rows if x["Action"] == r["Action"])})
sales_by_status = []
for r in sort_desc(group_sum(sales_rows, ["Status"], ["Sales", "GrossProfit"]), "Sales"):
    sales_by_status.append({"status": r["Status"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0, "orders": sum(1 for x in sales_rows if x["Status"] == r["Status"])})
# Detail per month, account, rep, action and status so month filters affect KPIs and tables.
sales_detail_rows = [dict(r, Orders=1) for r in sales_rows]
sales_detail = []
for r in sort_desc(group_sum(sales_detail_rows, ["InvoiceMonth", "OrderAccount", "SalesRep", "Action", "Status"], ["Sales", "GrossProfit", "Orders"]), "Sales"):
    sales_detail.append({
        "month": r["InvoiceMonth"], "account": r["OrderAccount"], "accountName": account_names.get(r["OrderAccount"], r["OrderAccount"]),
        "rep": r["SalesRep"], "action": r["Action"], "status": r["Status"],
        "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0,
        "orders": int(r["Orders"]),
    })
sales_top_accounts = []
for r in sort_desc(group_sum(sales_rows, ["OrderAccount", "SalesRep", "Action", "Status"], ["Sales", "GrossProfit"]), "Sales")[:15]:
    sales_top_accounts.append({"account": r["OrderAccount"], "accountName": account_names.get(r["OrderAccount"], r["OrderAccount"]), "rep": r["SalesRep"], "action": r["Action"], "status": r["Status"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2), "margin": round(r["GrossProfit"] / r["Sales"], 4) if r["Sales"] else 0})
sales_top_items = []
for r in sort_desc(group_sum(sales_enriched, ["ItemID", "ItemName", "ItemGroup"], ["Sales", "GrossProfit"]), "Sales")[:12]:
    sales_top_items.append({"itemId": r["ItemID"], "itemName": r["ItemName"], "group": r["ItemGroup"], "sales": round(r["Sales"], 2), "gp": round(r["GrossProfit"], 2)})

# Calls aggregates.
calls_total = sum(r["Calls"] for r in calls_rows)
calls_duration = sum(r["DurationMinutes"] for r in calls_rows)
calls_summary = {
    "calls": int(calls_total), "inbound": int(sum(r["Calls"] for r in calls_rows if r["Direction"] == "Inbound")),
    "outbound": int(sum(r["Calls"] for r in calls_rows if r["Direction"] == "Outbound")),
    "established": int(sum(r["Calls"] for r in calls_rows if r["Result"] == "Established")),
    "missed": int(sum(r["Calls"] for r in calls_rows if r["Result"] == "Missed")),
    "noAnswer": int(sum(r["Calls"] for r in calls_rows if r["Result"] == "No Answer")),
    "answerRate": round(sum(r["Calls"] for r in calls_rows if r["Result"] == "Established") / calls_total, 4) if calls_total else 0,
    "avgMinutes": round(calls_duration / calls_total, 2) if calls_total else 0,
    "reps": len({r["RepName"] for r in calls_rows}),
    "windowStart": min(r["CallMonth"] for r in calls_rows), "windowEnd": max(r["CallMonth"] for r in calls_rows),
}
calls_monthly = []
for r in sorted(group_sum(calls_rows, ["CallMonth"], ["Calls", "DurationMinutes"]), key=lambda x: x["CallMonth"]):
    calls_monthly.append({"month": r["CallMonth"], "calls": int(r["Calls"]), "minutes": round(r["DurationMinutes"], 1)})
calls_by_rep = []
for r in sort_desc(group_sum(calls_rows, ["RepName"], ["Calls", "DurationMinutes"]), "Calls")[:20]:
    calls_by_rep.append({"rep": r["RepName"], "calls": int(r["Calls"]), "minutes": round(r["DurationMinutes"], 1), "avgMinutes": round(r["DurationMinutes"] / r["Calls"], 2) if r["Calls"] else 0, "inbound": int(sum(x["Calls"] for x in calls_rows if x["RepName"] == r["RepName"] and x["Direction"] == "Inbound")), "outbound": int(sum(x["Calls"] for x in calls_rows if x["RepName"] == r["RepName"] and x["Direction"] == "Outbound")), "established": int(sum(x["Calls"] for x in calls_rows if x["RepName"] == r["RepName"] and x["Result"] == "Established"))})
calls_by_hour = [{"hour": int(r["CallHour"]), "calls": int(r["Calls"])} for r in call_hours]
calls_by_direction = [{"name": r["Direction"], "calls": int(r["Calls"])} for r in sort_desc(group_sum(calls_rows, ["Direction"], ["Calls"]), "Calls")]
calls_by_result = [{"name": r["Result"], "calls": int(r["Calls"])} for r in sort_desc(group_sum(calls_rows, ["Result"], ["Calls"]), "Calls")]
calls_by_type = [{"name": r["WbmCallType"], "calls": int(r["Calls"])} for r in sort_desc(calls_by_type_raw.to_dict("records"), "Calls")]
# Rep x direction x result aggregate so the HTML filters recompute exact totals.
calls_detail = []
for r in group_sum(calls_rows, ["RepName", "Direction", "Result"], ["Calls", "DurationMinutes"]):
    calls_detail.append({"rep": r["RepName"], "direction": r["Direction"], "result": r["Result"], "calls": int(r["Calls"]), "durationMinutes": round(r["DurationMinutes"], 1)})
calls_detail.sort(key=lambda r: (r["rep"], r["direction"], r["result"]))

# Login aggregates.
latest_day_rows = [r for r in logins_2026 if r["IsLatestDay"]]
latest_day_rows.sort(key=lambda r: r["AgentName"])
login_summary = {
    "latestDate": latest_login_date,
    "loggedInLatestDay": len({r["AgentName"] for r in latest_day_rows}),
    "rowsLatestDay": len(latest_day_rows),
    "agents2026": len({r["AgentName"] for r in logins_2026}),
    "rows2026": len(logins_2026),
    "avgHours": round(sum(r["HoursWorked"] for r in logins_2026) / max(1, len(logins_2026)), 2),
    "avgHoursLatestDay": round(sum(r["HoursWorked"] for r in latest_day_rows) / max(1, len(latest_day_rows)), 2),
    "shortShifts": sum(1 for r in logins_2026 if r["ShiftFlag"] == "Short"),
    "extendedShifts": sum(1 for r in logins_2026 if r["ShiftFlag"] == "Extended"),
    "shortLatestDay": sum(1 for r in latest_day_rows if r["ShiftFlag"] == "Short"),
    "extendedLatestDay": sum(1 for r in latest_day_rows if r["ShiftFlag"] == "Extended"),
    "firstLoginLatestDay": min((r["LoginTime"] for r in latest_day_rows if r["LoginTime"]), default=""),
    "lastLogoutLatestDay": max((r["LogoutTime"] for r in latest_day_rows if r["LogoutTime"]), default=""),
}
login_latest_day = [{"agent": r["AgentName"], "login": r["LoginTime"], "logout": r["LogoutTime"], "hours": r["HoursWorked"], "shift": r["ShiftFlag"], "status": "Clocked in" if not r["LogoutTime"] else "Clocked out"} for r in latest_day_rows]
login_by_shift = []
for r in sort_desc(group_sum(logins_2026, ["ShiftFlag"], ["HoursWorked"]), "HoursWorked"):
    login_by_shift.append({"shift": r["ShiftFlag"], "rows": sum(1 for x in logins_2026 if x["ShiftFlag"] == r["ShiftFlag"]), "avgHours": round(r["HoursWorked"] / max(1, sum(1 for x in logins_2026 if x["ShiftFlag"] == r["ShiftFlag"])), 2)})
login_top_agents = []
for r in sort_desc(group_sum(logins_2026, ["AgentName"], ["HoursWorked"]), "HoursWorked")[:15]:
    rows = [x for x in logins_2026 if x["AgentName"] == r["AgentName"]]
    login_top_agents.append({"agent": r["AgentName"], "days": len(rows), "hours": round(r["HoursWorked"], 1), "avgHours": round(r["HoursWorked"] / len(rows), 2) if rows else 0})

# Logistics aggregates.
log_total = len(logistics_rows)
logistics_summary = {
    "logs": log_total, "completed": sum(1 for r in logistics_rows if r["Status"] == "Completed"),
    "escalated": sum(1 for r in logistics_rows if "Escalated" in r["Status"]),
    "sentBack": sum(1 for r in logistics_rows if r["Status"] == "Sent Back"),
    "avgHours": round(sum(r["CompletionHours"] for r in logistics_rows) / max(1, log_total), 1),
    "coachingOpps": sum(1 for r in logistics_rows if r["CoachingOpp"].lower() == "true"),
    "windowStart": min(r["LogDate"] for r in logistics_rows), "windowEnd": max(r["LogDate"] for r in logistics_rows),
}
logistics_by_status = [{"name": r["Status"], "count": int(r["Logs"])} for r in sort_desc(group_sum(logistics_rows, ["Status"], ["Logs"]), "Logs")] if False else []
# group_sum expects numeric "Logs"; add it.
for r in logistics_rows:
    r["Logs"] = 1
logistics_by_status = [{"name": r["Status"], "count": int(r["Logs"])} for r in sort_desc(group_sum(logistics_rows, ["Status"], ["Logs"]), "Logs")]
logistics_by_issue = [{"name": r["IssueType"], "count": int(r["Logs"])} for r in sort_desc(group_sum(logistics_rows, ["IssueType"], ["Logs"]), "Logs")[:8]]
logistics_by_rep = [{"rep": r["Rep"], "count": int(r["Logs"])} for r in sort_desc(group_sum(logistics_rows, ["Rep"], ["Logs"]), "Logs")[:12]]
logistics_monthly = [{"month": r["LogMonth"], "count": int(r["Logs"])} for r in sorted(group_sum(logistics_rows, ["LogMonth"], ["Logs"]), key=lambda x: x["LogMonth"])]
logistics_recent = [{k: r[k] for k in ["LogDate", "Rep", "AccountNumber", "Status", "IssueType", "Warehouse", "CompletionHours", "Description"]} for r in logistics_rows[:20]]

# Leads aggregates.
leads_total = sum(r["Leads"] for r in leads_rows)
leads_summary = {
    "leads": int(leads_total), "converted": int(sum(r["Leads"] for r in leads_rows if r["Converted"])),
    "quotes": int(sum(r["Leads"] for r in leads_rows if r["Quote"])), "largeOpps": int(sum(r["Leads"] for r in leads_rows if r["LargeOpp"])),
    "conversionRate": round(sum(r["Leads"] for r in leads_rows if r["Converted"]) / leads_total, 4) if leads_total else 0,
    "reps": len({r["AssignedRep"] for r in leads_rows}),
}
leads_by_rep = [{"rep": r["AssignedRep"], "leads": int(r["Leads"]), "converted": int(sum(x["Leads"] for x in leads_rows if x["AssignedRep"] == r["AssignedRep"] and x["Converted"])), "quotes": int(sum(x["Leads"] for x in leads_rows if x["AssignedRep"] == r["AssignedRep"] and x["Quote"]))} for r in sort_desc(group_sum(leads_rows, ["AssignedRep"], ["Leads"]), "Leads")[:15]]
leads_by_region = [{"name": r["Region"], "leads": int(r["Leads"])} for r in sort_desc(group_sum(leads_rows, ["Region"], ["Leads"]), "Leads")]

# Employees aggregates.
emp_total = len(employees)
employees_summary = {
    "total": emp_total, "active": sum(1 for r in employees if r["Status"] == "Active"),
    "inactive": sum(1 for r in employees if r["Status"] == "Inactive"),
    "departments": len({r["Department"] for r in employees if r["Department"] != "Unassigned"}),
    "managers": len({r["Manager"] for r in employees if r["Manager"] != "Unassigned"}),
}
employees_by_dept = [{"name": r["Department"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in employees], ["Department"], ["Count"]), "Count")[:12]]
employees_by_manager = [{"name": r["Manager"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in employees], ["Manager"], ["Count"]), "Count")[:10]]
employees_sample = [{k: r[k] for k in ["Employee Name", "Status", "Department", "Title", "Manager", "SR Manager", "Shift", "Location"]} for r in employees[:40]]

# Time Off aggregates.
timeoff_summary = {
    "requests": len(timeoff_rows), "ptoHours": round(sum(r["PTOHours"] for r in timeoff_rows), 1),
    "approved": sum(1 for r in timeoff_rows if r["ManagerApproval"].lower() == "yes"),
    "completed": sum(1 for r in timeoff_rows if r["Completed"].lower() == "yes"),
    "approvalRate": round(sum(1 for r in timeoff_rows if r["ManagerApproval"].lower() == "yes") / max(1, len(timeoff_rows)), 4),
    "windowStart": min((r["CreatedOn"] or "")[:10] for r in timeoff_rows), "windowEnd": max((r["CreatedOn"] or "")[:10] for r in timeoff_rows),
}
timeoff_by_leave = [{"name": r["LeaveType"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in timeoff_rows], ["LeaveType"], ["Count"]), "Count")[:10]]
timeoff_by_dept = [{"name": r["Department"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in timeoff_rows], ["Department"], ["Count"]), "Count")[:10]]
timeoff_monthly = []
for r in sorted(group_sum([dict(x, Count=1, Month=(x["CreatedOn"] or "")[:7]) for x in timeoff_rows], ["Month"], ["Count"]), key=lambda x: x["Month"]):
    timeoff_monthly.append({"month": r["Month"], "count": int(r["Count"])})
timeoff_recent = [{k: r[k] for k in ["CreatedOn", "EmployeeName", "Department", "LeaveType", "PTOHours", "ManagerApproval", "Completed"]} for r in timeoff_rows[:20]]

# Approvals aggregates.
approvals_summary = {
    "total": len(approvals), "approved": sum(1 for r in approvals if "Approved" in r["Result"]),
    "completed": sum(1 for r in approvals if r["Status"] == "Completed"),
    "pending": sum(1 for r in approvals if r["Status"] != "Completed"),
    "approvalRate": round(sum(1 for r in approvals if "Approved" in r["Result"]) / max(1, len(approvals)), 4),
}
approvals_recent = [{k: r[k] for k in ["CreatedOn", "CompletedOn", "OwnerName", "Status", "Result", "Priority", "RequestType"]} for r in approvals[:20]]

# Performance reviews.
reviews_summary = {
    "total": len(reviews), "exceeds": sum(1 for r in reviews if r["OverallRating"].lower() == "exceeds"),
    "meets": sum(1 for r in reviews if r["OverallRating"].lower() == "meets"),
    "outboundCalls": int(sum(r["OutboundCalls"] for r in reviews)),
    "avgOutbound": round(sum(r["OutboundCalls"] for r in reviews) / max(1, len(reviews)), 0),
}
reviews_list = [{k: r[k] for k in ["EmployeeName", "ReviewDate", "ReviewType", "Department", "JobTitle", "Manager", "OverallRating", "OutboundCalls", "ApprovalStatus"]} for r in reviews]

# MVGO aggregates.
mvgo_summary = {
    "requests": len(mvgo_rows), "completed": sum(1 for r in mvgo_rows if r["CompletionTime"]),
    "active": sum(1 for r in mvgo_rows if r["Status"] == "Active"),
    "windowStart": min((r["RequestDate"] or "")[:10] for r in mvgo_rows), "windowEnd": max((r["RequestDate"] or "")[:10] for r in mvgo_rows),
}
mvgo_by_action = [{"name": r["RequestedAction"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in mvgo_rows], ["RequestedAction"], ["Count"]), "Count")[:8]]
mvgo_by_concern = [{"name": r["Concern"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in mvgo_rows], ["Concern"], ["Count"]), "Count")[:8]]
mvgo_recent = [{k: r[k] for k in ["RequestDate", "EmployeeName", "Company", "RequestedAction", "Concern", "Status"]} for r in mvgo_rows[:20]]

# Prospecting aggregates.
pros_summary = {
    "accounts": len(pros_rows), "reps": len({r["Rep"] for r in pros_rows}),
    "actions": len({r["Action"] for r in pros_rows}),
    "windowStart": min((r["CreatedOn"] or "")[:10] for r in pros_rows), "windowEnd": max((r["CreatedOn"] or "")[:10] for r in pros_rows),
}
pros_by_action = [{"name": r["Action"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in pros_rows], ["Action"], ["Count"]), "Count")[:10]]
pros_by_rep = [{"name": r["Rep"], "count": int(r["Count"])} for r in sort_desc(group_sum([dict(r, Count=1) for r in pros_rows], ["Rep"], ["Count"]), "Count")[:12]]
pros_recent = [{k: r[k] for k in ["CreatedOn", "AccountNumber", "AccountName", "Rep", "Action", "HelpStatus", "FollowUp"]} for r in pros_rows[:20]]

# Garage and Avaya report catalog (pages + measures) for the Data Sources page.
report_catalog = []
try:
    with zipfile.ZipFile(ROOT / "Garage.pbix") as z:
        raw = z.read("Report/Layout").decode("utf-16-le", errors="ignore")
        if not raw.strip().startswith("{"):
            raw = z.read("Report/Layout").decode("utf-8", errors="ignore")
        for s in json.loads(raw).get("sections", []):
            name = (s.get("displayName") or s.get("name") or "").strip()
            if name:
                report_catalog.append({"Source": "Garage", "Report": "Garage.pbix", "Kind": "Page", "Name": name, "Detail": "Live connection report page"})
except Exception:
    pass
report_catalog.append({"Source": "Garage", "Report": "Garage.pbix", "Kind": "Fields", "Name": "Sales field catalog", "Detail": "InvoiceDate, OrderAccount, Sales, GP, ItemID, Item Group, Rep, Route, Branch"})
try:
    with zipfile.ZipFile(ROOT / "Avaya Phone Call Details.pbix") as z:
        pages_meta = json.loads(z.read("Report/definition/pages/pages.json").decode("utf-8"))
        for pid in pages_meta.get("pageOrder", []):
            pj = json.loads(z.read(f"Report/definition/pages/{pid}/page.json").decode("utf-8"))
            name = (pj.get("displayName") or "").strip()
            if name:
                report_catalog.append({"Source": "Avaya", "Report": "Avaya Phone Call Details.pbix", "Kind": "Page", "Name": name, "Detail": "Call detail report page"})
except Exception:
    pass
try:
    avaya_measures = pd.read_csv(EXTRACT / "avaya_measures.csv")
    for _, r in avaya_measures.iterrows():
        name = text(r.get("Name"))
        if not name:
            continue
        detail = f"{text(r.get('TableName'), 'Measures')} / {text(r.get('DisplayFolder'), 'Measures')}"
        report_catalog.append({"Source": "Avaya", "Report": "Avaya Phone Call Details.pbix", "Kind": "Measure", "Name": name, "Detail": detail})
except Exception:
    pass
dump(DATA / "report_catalog.json", report_catalog)

html_data = {
    "meta": {
        "label": "LOCAL TEST DATA - SYNTHETIC SALES + SOURCE EXTRACTS",
        "generatedAt": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
        "dataAsOf": latest_login_date,
        "refreshMinutes": 5,
        "refreshMs": 300000,
        "salesWindow": {"start": sales_start.isoformat(), "end": sales_end.isoformat()},
        "notes": [
            "Sales are synthetic 12-month local test rows built from the Employee HUB sales schema and relationships because the source sales tables are live connections with no local cache.",
            "Login/Logout, calls, logistics, leads and employees come from local extracts of the supplied PBIX files.",
            "Time Off, Approvals, Performance Reviews, MVGO and Prospecting come from the supplied Excel examples.",
            "No live service calls. No source prefix names are shown in the app.",
        ],
    },
    "overview": {
        "totalActions": actions["total"], "auditCoverage": actions["auditCoverage"], "sales": sales_summary["sales"],
        "margin": sales_summary["margin"], "calls": calls_summary["calls"], "loggedInLatestDay": login_summary["loggedInLatestDay"],
        "latestLoginDate": latest_login_date, "activeEmployees": employees_summary["active"], "logistics": logistics_summary["logs"],
        "leads": leads_summary["leads"], "upcoming": actions["upcoming"],
    },
    "actions": actions,
    "sales": {
        "summary": sales_summary, "monthly": sales_monthly, "byRep": sales_by_rep, "byItemGroup": sales_by_item,
        "byAction": sales_by_action, "byStatus": sales_by_status, "detail": sales_detail,
        "topAccounts": sales_top_accounts, "topItems": sales_top_items,
    },
    "calls": {
        "summary": calls_summary, "monthly": calls_monthly, "byRep": calls_by_rep, "byHour": calls_by_hour,
        "byDirection": calls_by_direction, "byResult": calls_by_result, "byType": calls_by_type, "detail": calls_detail,
    },
    "logins": {
        "summary": login_summary, "latestDay": login_latest_day, "monthly": login_monthly,
        "byShift": login_by_shift, "topAgents": login_top_agents,
    },
    "logistics": {
        "summary": logistics_summary, "byStatus": logistics_by_status, "byIssue": logistics_by_issue,
        "byRep": logistics_by_rep, "monthly": logistics_monthly, "recent": logistics_recent,
    },
    "leads": {
        "summary": leads_summary, "byRep": leads_by_rep, "byRegion": leads_by_region, "recent": leads_recent,
    },
    "workforce": {
        "employees": {"summary": employees_summary, "byDept": employees_by_dept, "byManager": employees_by_manager, "sample": employees_sample},
        "timeOff": {"summary": timeoff_summary, "byLeave": timeoff_by_leave, "byDept": timeoff_by_dept, "monthly": timeoff_monthly, "recent": timeoff_recent},
        "approvals": {"summary": approvals_summary, "recent": approvals_recent},
        "reviews": {"summary": reviews_summary, "list": reviews_list},
        "mvgo": {"summary": mvgo_summary, "byAction": mvgo_by_action, "byConcern": mvgo_by_concern, "recent": mvgo_recent},
        "prospecting": {"summary": pros_summary, "byAction": pros_by_action, "byRep": pros_by_rep, "recent": pros_recent},
    },
    "sources": sources,
    "reportCatalog": report_catalog,
}
dump(HTML_OUT, html_data)

summary = {
    "sales": len(sales_rows), "customers": len(customers), "items": len(items), "calendar": len(calendar),
    "logins2026": len(logins_2026), "loginMonthly": len(login_monthly), "latestLoginDate": latest_login_date,
    "callsAgg": len(calls_rows), "logistics": len(logistics_rows), "leads": len(leads_rows),
    "employees": len(employees), "timeOff": len(timeoff_rows), "approvals": len(approvals),
    "reviews": len(reviews), "mvgo": len(mvgo_rows), "prospecting": len(pros_rows), "sources": len(sources), "reportCatalog": len(report_catalog),
    "htmlBytes": HTML_OUT.stat().st_size,
    "salesTotal": sales_summary["sales"], "salesGP": sales_summary["gp"], "salesMargin": sales_summary["margin"],
    "callsTotal": calls_summary["calls"], "loggedInLatestDay": login_summary["loggedInLatestDay"],
}
dump_pretty(EXTRACT / "suite-data-summary.json", summary)
print(json.dumps(summary, indent=2))
