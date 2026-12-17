"""Extract local source data for the Reporting Suite.

Sources:
- Existing Action Tracker synthetic test data (facts, audits, org, mock accounts).
- ACT Employee HUB.pbix (pbixray): CSW Calls, Logistics_Log, Leads Table,
  Employee Information. Sales tables in the HUB are live connections with no
  local cache, so 12-month sales are generated from the source schema and
  relationships and tied to the Action Tracker test accounts, reps, actions
  and statuses.
- Login Logout Reporting.pbix (pbixray): 2024-2026 login/logout rows.
- Excel examples: Table Examples.xlsx, MVGO Countsxlsx.xlsx, Prospecting Dataset.xlsx.
- Garage.pbix and Avaya Phone Call Details.pbix: report catalog metadata.

All output is local test data. No live service calls. No cr714_ names are
written to any front-end column or HTML field.
"""
from __future__ import annotations

import json
import random
import re
from collections import defaultdict
from datetime import date, datetime, timedelta

import pandas as pd
from pbixray import PBIXRay

from suite_common import (
    DATA, ROOT, clean, day, hhmm, iso, month_key, num, read_sheet, rep_key, text,
)


# ---------------------------------------------------------------------------
# 1. Action Tracker base data (existing synthetic test data)
# ---------------------------------------------------------------------------
def load_base() -> dict:
    facts = json.loads((DATA / "facts.json").read_text(encoding="utf-8"))
    facts3 = json.loads((DATA / "facts_3month.json").read_text(encoding="utf-8"))
    audits = json.loads((DATA / "audits.json").read_text(encoding="utf-8"))
    audit_changes = json.loads((DATA / "audit_changes.json").read_text(encoding="utf-8"))
    org = json.loads((DATA / "org.json").read_text(encoding="utf-8"))
    org_by_rep = {row["Rep"]: row for row in org}
    reps = [row["Rep"] for row in org]

    mock = json.loads((ROOT / "mock-data.json").read_text(encoding="utf-8"))
    account_names = {}
    for key in [
        "cr714_accountmanagementdatasets", "cr714_cadencedatasets",
        "cr714_prospectingdatasets", "cr714_leads_2s", "cr714_louisebrowndatasets",
    ]:
        for row in mock.get(key, {}).get("value", []):
            acct = row.get("cr714_accountnum")
            name = row.get("cr714_accountname") or row.get("cr714_company") or row.get("cr714_acctname")
            if acct and name:
                account_names[acct] = name
    accounts = sorted({row["AccountNumber"] for row in facts})
    for i, acct in enumerate(accounts, 1):
        account_names.setdefault(acct, f"Account {acct}")

    latest_fact = {}
    for row in sorted(facts, key=lambda r: r["FactActivityDate"]):
        latest_fact[row["AccountNumber"]] = row
    account_action = {a: latest_fact.get(a, {}).get("FactAction", "Follow Up") for a in accounts}
    account_status = {}
    for a in accounts:
        eff = latest_fact.get(a, {}).get("FactEffectiveAction") or ""
        account_status[a] = eff if eff else "No Action"
    account_rep = {a: latest_fact.get(a, {}).get("AccountRep", reps[0]) for a in accounts}

    return {
        "facts": facts, "facts3": facts3, "audits": audits, "audit_changes": audit_changes,
        "org": org, "org_by_rep": org_by_rep, "reps": reps, "account_names": account_names,
        "accounts": accounts, "account_action": account_action, "account_status": account_status,
        "account_rep": account_rep,
    }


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


def build_sales(base: dict) -> dict:
    rng = random.Random(20261217)
    accounts = base["accounts"]
    account_names = base["account_names"]
    account_action = base["account_action"]
    account_status = base["account_status"]
    account_rep = base["account_rep"]
    org = base["org"]
    org_by_rep = base["org_by_rep"]

    items = []
    item_seq = 0
    for group, names in ITEM_GROUPS:
        for name in names:
            item_seq += 1
            cost = round(rng.uniform(4, 180), 2)
            price = round(cost * rng.uniform(1.22, 1.55), 2)
            items.append({
                "Item ID": f"ITM-{1000 + item_seq}",
                "Item Name": name,
                "Item Group": group,
                "Unit Cost": cost,
                "Unit Price": price,
            })
    item_by_id = {row["Item ID"]: row for row in items}

    cities = [
        ("Hartford", "CT", "06103"), ("New Haven", "CT", "06510"), ("Stamford", "CT", "06901"),
        ("Springfield", "MA", "01103"), ("Providence", "RI", "02903"), ("New York", "NY", "10001"),
        ("Newark", "NJ", "07102"), ("Albany", "NY", "12207"), ("Boston", "MA", "02108"),
        ("Worcester", "MA", "01608"),
    ]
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
            "Email": f"orders@{''.join(ch for ch in account_names[acct].lower() if ch.isalnum())[:18]}.example",
            "Classification": ["Key Account", "Growth", "Standard", "Standard"][i % 4],
            "Sales Rep": rep,
            "Rep Group": org_row.get("Department", "Sales"),
        })
    customer_by_acct = {row["Account Number"]: row for row in customers}

    sales_reps = []
    for row in org:
        sales_reps.append({
            "RepKey": rep_key(row["Rep"]),
            "Rep Name": row["Rep"],
            "Rep Group": row["Department"],
            "Manager": row["Manager"],
            "SR Manager": row["SR Manager"],
            "Department": row["Department"],
            "Status": "Active",
        })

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
    for m in range(12):
        y = 2025 + (11 + m) // 12
        mo = (11 + m) % 12 + 1
        first = date(y, mo, 1)
        last = date(y + (mo == 12), (mo % 12) + 1, 1) - timedelta(days=1)
        if first < sales_start:
            first = sales_start
        if last > sales_end:
            last = sales_end
        days = (last - first).days + 1
        for _ in range(170):
            acct = rng.choice(accounts)
            cust = customer_by_acct[acct]
            rep = cust["Sales Rep"]
            item = rng.choice(items)
            qty = rng.choice([1, 1, 2, 2, 3, 4, 5, 8, 10, 12, 20, 25])
            unit_price = item["Unit Price"] * rng.uniform(0.94, 1.06)
            sales_amt = round(qty * unit_price, 2)
            gp = round(sales_amt * rng.uniform(0.22, 0.38), 2)
            inv_date = first + timedelta(days=rng.randrange(days))
            order_seq += 1
            sales_rows.append({
                "InvoiceDate": inv_date.isoformat(),
                "InvoiceMonth": inv_date.strftime("%Y-%m"),
                "OrderAccount": acct,
                "ItemID": item["Item ID"],
                "SalesRep": rep,
                "SalesRepKey": rep_key(rep),
                "Action": account_action[acct],
                "Status": account_status[acct],
                "DeliveryMode": rng.choice(delivery_modes),
                "Route": rng.choice(routes),
                "DeliveryAddress": f"{cust['Address']}, {cust['City']}, {cust['State']} {cust['Zip']}",
                "Sales": sales_amt,
                "GrossProfit": gp,
                "MarginPct": round(gp / sales_amt, 4) if sales_amt else 0,
            })
    sales_rows.sort(key=lambda r: (r["InvoiceDate"], r["OrderAccount"], r["ItemID"]))
    for i, row in enumerate(sales_rows, 1):
        row["OrderNumber"] = f"SO-{100000 + i}"

    return {
        "sales_rows": sales_rows, "customers": customers, "sales_reps": sales_reps,
        "items": items, "calendar": calendar, "item_by_id": item_by_id,
        "sales_start": sales_start, "sales_end": sales_end,
    }


# ---------------------------------------------------------------------------
# 3. Login / Logout (Login Logout Reporting.pbix)
# ---------------------------------------------------------------------------
def extract_logins() -> dict:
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

    monthly = defaultdict(lambda: {"rows": [], "agents": set()})
    for r in login_frames:
        bucket = monthly[(r["LoginMonth"], r["Year"])]
        bucket["rows"].append(r)
        bucket["agents"].add(r["AgentName"])
    login_monthly = []
    for (ym, year), bucket in sorted(monthly.items()):
        rows = bucket["rows"]
        login_monthly.append({
            "MonthKey": ym,
            "MonthName": datetime.strptime(ym, "%Y-%m").strftime("%b %Y"),
            "Year": int(year),
            "MonthNumber": int(ym[5:7]),
            "Logins": len(rows),
            "Agents": len(bucket["agents"]),
            "AvgHours": round(sum(x["HoursWorked"] for x in rows) / max(1, len(rows)), 2),
            "ShortShifts": sum(1 for x in rows if x["ShiftFlag"] == "Short"),
            "ExtendedShifts": sum(1 for x in rows if x["ShiftFlag"] == "Extended"),
        })
    return {
        "login_frames": login_frames, "logins_2026": logins_2026,
        "latest_login_date": latest_login_date, "login_monthly": login_monthly,
    }


# ---------------------------------------------------------------------------
# 4-7. Employee HUB tables (one PBIXRay open)
# ---------------------------------------------------------------------------
def extract_employee_hub() -> dict:
    hub = PBIXRay(str(ROOT / "ACT Employee HUB.pbix"))

    # Calls.
    calls_raw = hub.get_table(
        "CSW Calls - 2025 Thru Current",
        columns=[
            "StartTime", "CallDirection", "CallResult", "CallSource",
            "CallDurationMinutes", "DurationSecs", "RingTimeSecs", "WrapUpTimeSecs",
            "OwnerName", "AccountName",
        ],
    )
    calls_raw = calls_raw[calls_raw["StartTime"].notna()].copy()
    calls_raw["StartTime"] = pd.to_datetime(calls_raw["StartTime"], errors="coerce")
    calls_raw = calls_raw[calls_raw["StartTime"] >= pd.Timestamp("2026-01-01")]
    calls_raw["CallMonth"] = calls_raw["StartTime"].dt.strftime("%Y-%m")
    calls_raw["CallHour"] = calls_raw["StartTime"].dt.hour
    calls_raw["RepName"] = calls_raw["OwnerName"].fillna("Unassigned").astype(str)
    calls_raw["Direction"] = calls_raw["CallDirection"].fillna("Unknown").astype(str)
    calls_raw["Result"] = calls_raw["CallResult"].fillna("Unknown").astype(str)
    calls_raw["CallSource"] = calls_raw["CallSource"].fillna("Unknown").astype(str)
    calls_raw["DurationMinutes"] = pd.to_numeric(calls_raw["CallDurationMinutes"], errors="coerce").fillna(0)
    calls_raw["RingSeconds"] = pd.to_numeric(calls_raw["RingTimeSecs"], errors="coerce").fillna(0)
    calls_raw["WrapSeconds"] = pd.to_numeric(calls_raw["WrapUpTimeSecs"], errors="coerce").fillna(0)
    calls_raw["Calls"] = 1

    calls_agg = calls_raw.groupby(
        ["CallMonth", "RepName", "Direction", "Result"], as_index=False
    ).agg(
        Calls=("Calls", "sum"), DurationMinutes=("DurationMinutes", "sum"),
        RingSeconds=("RingSeconds", "sum"), WrapSeconds=("WrapSeconds", "sum"),
    )
    calls_agg["DurationMinutes"] = calls_agg["DurationMinutes"].round(2)
    calls_agg["RingSeconds"] = calls_agg["RingSeconds"].round(0)
    calls_agg["WrapSeconds"] = calls_agg["WrapSeconds"].round(0)
    calls_rows = calls_agg.to_dict("records")
    for r in calls_rows:
        r["CallKey"] = f"{r['CallMonth']}|{r['RepName']}|{r['Direction']}|{r['Result']}"
        r["CallDate"] = f"{r['CallMonth']}-01T00:00:00"
    calls_rows.sort(key=lambda r: (r["CallMonth"], r["RepName"], r["Direction"], r["Result"]))

    calls_hour_raw = calls_raw.groupby(["CallMonth", "CallHour"], as_index=False).agg(
        Calls=("Calls", "sum"), DurationMinutes=("DurationMinutes", "sum")
    )
    calls_hour_raw["DurationMinutes"] = calls_hour_raw["DurationMinutes"].round(2)
    call_hours = calls_hour_raw.to_dict("records")
    for r in call_hours:
        r["CallDate"] = f"{r['CallMonth']}-01T00:00:00"
    call_hours.sort(key=lambda r: (r["CallMonth"], r["CallHour"]))

    # Logistics.
    log_raw = hub.get_table(
        "Logistics_Log",
        columns=[
            "LogDate", "Rep", "AccountNumber", "Status", "IssueType", "Process",
            "Warehouse", "StartTime", "CompletionTime", "CoachingOpp", "Description",
            "SalesOrderNumber",
        ],
    )
    log_raw["LogDate"] = pd.to_datetime(log_raw["LogDate"], errors="coerce")
    log_raw = log_raw[log_raw["LogDate"].notna()].copy()
    log_raw["CompletionHours"] = (
        pd.to_datetime(log_raw["CompletionTime"], errors="coerce")
        - pd.to_datetime(log_raw["StartTime"], errors="coerce")
    ).dt.total_seconds() / 3600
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

    # Leads.
    leads_raw = hub.get_table(
        "Leads Table",
        columns=[
            "UploadDate", "AccountNum", "AccountName", "AssignedRep", "Action", "Region",
            "cr714_quote", "cr714_largeopp", "cr714_convertedtoaccount", "Follow Up", "LeadNotes",
        ],
    )
    leads_agg = leads_raw.copy()
    for src, dst in [
        ("cr714_quote", "Quote"), ("cr714_largeopp", "LargeOpp"),
        ("cr714_convertedtoaccount", "Converted"),
    ]:
        leads_agg[dst] = leads_agg[src].fillna(False).astype(bool)
    leads_agg["UploadDate"] = pd.to_datetime(leads_agg["UploadDate"], errors="coerce").dt.strftime("%Y-%m-%d").fillna("2026-08-10")
    leads_agg["AssignedRep"] = leads_agg["AssignedRep"].fillna("Unassigned").astype(str)
    leads_agg["Action"] = leads_agg["Action"].fillna("Lead").astype(str)
    leads_agg["Region"] = leads_agg["Region"].fillna("Unassigned").astype(str)
    leads_agg["Leads"] = 1
    leads_summary = leads_agg.groupby(
        ["UploadDate", "AssignedRep", "Action", "Region", "Quote", "LargeOpp", "Converted"],
        as_index=False,
    ).agg(Leads=("Leads", "sum"))
    leads_rows = leads_summary.to_dict("records")
    leads_rows.sort(key=lambda r: (r["UploadDate"], r["AssignedRep"]))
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

    # Employees.
    emp_raw = hub.get_table(
        "Employee Information",
        columns=[
            "Name", "Rep Name", "Status", "Manager Assigned", "SR Manager", "Department",
            "Title", "Shift Selection", "Break Selection", "Supervisors", "Backup CSR",
            "Email Address", "Phone Extension", "Start Date", "Location", "City of Residence",
        ],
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

    return {
        "calls_rows": calls_rows, "call_hours": call_hours,
        "logistics_rows": logistics_rows, "leads_rows": leads_rows, "leads_recent": leads_recent,
        "employees": employees,
    }


# ---------------------------------------------------------------------------
# 8. Excel examples: Time Off, Approvals, Performance Reviews, MVGO, Prospecting
# ---------------------------------------------------------------------------
MVGO_CATEGORY_RULES = (
    (("janitor", "jansan", "jan/san", "jan san"), "Janitorial Supplies"),
    (("break", "coffee", "snack", "pantry"), "Breakroom"),
    (("custom print", "promo"), "Print & Promo"),
    (("office", "paper", "toner"), "Office & Print"),
    (("food",), "Foodservice"),
    (("water",), "Water"),
    (("auto",), "Automotive"),
    (("hospital",), "Hospitality"),
    (("ship", "packag"), "Shipping & Packaging"),
    (("furniture",), "Furniture"),
    (("safety", "medical", "ppe"), "Safety & Medical"),
    (("tech",), "Technology"),
)

MVGO_ACTION_RULES = (
    (("currently buying", "category opp"), "Currently Buying - Category Opp."),
    (("loss", "win-back", "winback", "win back"), "Loss/Win-back - Over 60 Days"),
    (("save", "trouble"), "Save/Trouble - Last 30 Days"),
    (("new buyer", "meet"), "New Buyer/Contact - Meet & Greet"),
)

MVGO_CONCERN_RULES = (
    (("pricing", "price"), "Pricing"),
    (("quote",), "Quote Follow Up"),
    (("service", "delivery", "driver"), "Service/Delivery"),
    (("buyer", "decision"), "New Buyer/DM"),
    (("pke",), "PKE Opportunity"),
    (("catalog",), "Catalog Request"),
    (("non-buy", "nonbuy", "non buy"), "Non-Buy"),
    (("water",), "Water Opportunity"),
)


def mvgo_person(value) -> str:
    raw = text(value)
    if not raw or raw.lower() in {"none", "unassigned", "unknown", "unknown name"}:
        return "Unassigned"
    raw = re.sub(r"\s+", " ", raw).strip()
    return " ".join(part[:1].upper() + part[1:].lower() for part in raw.split(" ") if part)


def mvgo_values(value) -> list[str]:
    raw = text(value)
    if not raw:
        return []
    # Split jammed category pairs such as WaterJanitorial Supplies.
    raw = re.sub(r"(?<=[a-z])(?=(Water|Janitorial|Breakroom|Foodservice|Hospitality|Shipping|Furniture|Office|Automotive)\b)", "; ", raw, flags=re.I)
    src = raw
    if raw.lstrip().startswith("["):
        try:
            arr = json.loads(raw)
            src = "\n".join(str(x) for x in arr) if isinstance(arr, list) else raw
        except Exception:
            src = raw.strip("[]\"' ")
    parts = []
    for part in re.split(r"[\n,;]+", src):
        p = re.sub(r"\s+", " ", part).strip(" -\u2022\t\"'")
        if p and p.lower() not in {"none", "n/a", "na", "null", "unspecified"}:
            parts.append(p)
    return parts


def mvgo_categories(value) -> list[str]:
    out = []
    for part in mvgo_values(value):
        s = part.lower()
        cat = next((label for keys, label in MVGO_CATEGORY_RULES if any(k in s for k in keys)), part.title())
        if cat not in out:
            out.append(cat)
    return out


def mvgo_concerns(value) -> list[str]:
    out = []
    for part in mvgo_values(value):
        s = part.lower()
        concern = next((label for keys, label in MVGO_CONCERN_RULES if any(k in s for k in keys)), part.title())
        if concern not in out:
            out.append(concern)
    return out


def mvgo_requested_actions(value) -> list[str]:
    out = []
    for part in mvgo_values(value):
        s = part.lower()
        action = next((label for keys, label in MVGO_ACTION_RULES if any(k in s for k in keys)), part.title()[:60])
        if action not in out:
            out.append(action)
    return out


def extract_excel_examples() -> dict:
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

    mvgo_raw = read_sheet("MVGO Countsxlsx.xlsx", "Manual Requests")
    mvgo_raw.sort(key=lambda r: str(r.get("createdon") or ""), reverse=True)
    mvgo_rows = []
    for idx, r in enumerate(mvgo_raw[:5000]):
        created = iso(r.get("createdon"))
        request_id = text(r.get("cr714_mvgocatalogrequestdataid")) or f"MVGO-{idx + 1}"
        cats = mvgo_categories(r.get("cr714_categoryopportunitycatalog"))
        concerns = mvgo_concerns(r.get("cr714_concern"))
        actions = mvgo_requested_actions(r.get("cr714_requestedaction"))
        mvgo_rows.append({
            "RequestID": request_id,
            "RequestDate": created,
            "RequestMonth": (created or "")[:7],
            "EmployeeName": mvgo_person(r.get("cr714_name")),
            "Company": text(r.get("cr714_companyname"), "Unassigned"),
            "AccountNumber": text(r.get("cr714_customeraccountnumber")),
            "RequestedAction": " / ".join(actions) or "Unspecified",
            "CategoryOpportunity": "; ".join(cats),
            "PrimaryCategory": cats[0] if cats else "Unspecified",
            "Concern": "; ".join(concerns) or "Unspecified",
            "PrimaryConcern": concerns[0] if concerns else "Unspecified",
            "Status": text(r.get("statuscodename"), "Unknown"),
            "StartTime": iso(r.get("cr714_starttime")),
            "CompletionTime": iso(r.get("cr714_completiontime")),
            "Notes": text(r.get("cr714_callinstructionsnotes"))[:300],
        })

    pros_raw = read_sheet("Prospecting Dataset.xlsx", "cr714_prospectingdataset")
    pros_raw.sort(key=lambda r: str(r.get("createdon") or ""), reverse=True)
    pros_rows = []
    for r in pros_raw[:1000]:
        pros_rows.append({
            "CreatedOn": iso(r.get("createdon")),
            "AccountNumber": text(r.get("cr714_accountnum")),
            "AccountName": text(r.get("cr714_acctname"), "Unassigned"),
            "Rep": text(r.get("cr714_repassigned")) or text(r.get("cr714_accountrep"), "Unassigned"),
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

    return {
        "timeoff_rows": timeoff_rows, "approvals": approvals, "reviews": reviews,
        "mvgo_rows": mvgo_rows, "pros_rows": pros_rows,
    }


# ---------------------------------------------------------------------------
# 9. Data sources catalog
# ---------------------------------------------------------------------------
def build_sources(latest_login_date: str) -> list[dict]:
    return [
        {"Source": "Action Tracker", "File": "Action Tracker.pbix", "Table": "ACT Fact Table / Audit Log / Org", "Rows": 158, "Columns": 14, "Refresh": "Daily", "Notes": "Existing Action Tracker test data; actions, audits, org hierarchy."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "ACT Fact Table", "Rows": 347699, "Columns": 75, "Refresh": "Daily", "Notes": "Full ACT fact table. Local extract keeps the Action Tracker test slice."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "CSW Calls - 2025 Thru Current", "Rows": 2351947, "Columns": 40, "Refresh": "Daily", "Notes": "Call detail. Aggregated to month, rep, direction, result, type and month x hour."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Logistics_Log", "Rows": 27607, "Columns": 44, "Refresh": "Daily", "Notes": "Logistics issues and coaching. Recent 2,000 rows kept locally."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Leads Table", "Rows": 9184, "Columns": 23, "Refresh": "Daily", "Notes": "Leads with quote, large opportunity and conversion flags."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "Employee Information", "Rows": 568, "Columns": 73, "Refresh": "Daily", "Notes": "Employee, manager, SR manager, department and shift fields."},
        {"Source": "Employee HUB", "File": "ACT Employee HUB.pbix", "Table": "FactInvoice_logicapplied", "Rows": 0, "Columns": 7, "Refresh": "Live connection", "Notes": "Sales table is a live connection with no local cache. 12-month local test sales use the same schema and relationships."},
        {"Source": "Garage", "File": "Garage.pbix", "Table": "Sales report (live connection)", "Rows": 0, "Columns": 0, "Refresh": "Live connection", "Notes": "22 sales pages, 32 unique fields and 1 measure cataloged in Report Catalog."},
        {"Source": "Avaya", "File": "Avaya Phone Call Details.pbix", "Table": "Avaya Details / Call Details / Rep Details", "Rows": 0, "Columns": 54, "Refresh": "Daily", "Notes": "8 call pages and 45 measures ingested. Local call data comes from CSW Calls in the HUB."},
        {"Source": "Login Logout", "File": "Login Logout Reporting.pbix", "Table": "2024 / 2025 / 2026", "Rows": 103290, "Columns": 10, "Refresh": "Daily", "Notes": f"Login and logout times, hours worked, short/extended shift flags. Latest day in local data: {latest_login_date}."},
        {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Time Off Table", "Rows": 10256, "Columns": 54, "Refresh": "Weekly", "Notes": "Recent 2,000 time-off requests kept locally."},
        {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Approvals Table", "Rows": 89, "Columns": 99, "Refresh": "Weekly", "Notes": "All approval rows kept locally."},
        {"Source": "Excel examples", "File": "Table Examples.xlsx", "Table": "Performance Review Table", "Rows": 25, "Columns": 95, "Refresh": "Quarterly", "Notes": "All performance review rows kept locally."},
        {"Source": "Excel examples", "File": "MVGO Countsxlsx.xlsx", "Table": "Manual Requests", "Rows": 16632, "Columns": 53, "Refresh": "Weekly", "Notes": "Recent 5,000 MVGO manual requests kept locally; rep names, requested actions, categories and concerns normalized."},
        {"Source": "Excel examples", "File": "Prospecting Dataset.xlsx", "Table": "Prospecting Dataset", "Rows": 4584, "Columns": 61, "Refresh": "Weekly", "Notes": "Recent 1,000 prospecting rows kept locally."},
        {"Source": "Excel examples", "File": "Daytona Lists Example Datasets from Live.xlsx", "Table": "Account Management / Cadence / Prospecting / Logistics / Employee Info", "Rows": 114802, "Columns": 185, "Refresh": "Reference", "Notes": "Field examples used to normalize names and confirm source columns."},
        {"Source": "Excel examples", "File": "Louise Brown Dataset.xlsx", "Table": "Louise Brown Dataset", "Rows": 92917, "Columns": 23, "Refresh": "Reference", "Notes": "Field examples used to normalize names and confirm source columns."},
    ]


def extract_all() -> dict:
    base = load_base()
    sales = build_sales(base)
    logins = extract_logins()
    hub = extract_employee_hub()
    excel = extract_excel_examples()
    sources = build_sources(logins["latest_login_date"])
    from suite_catalog import extract_catalog
    catalog = extract_catalog()
    return {
        "base": base, "sales": sales, "logins": logins, "hub": hub,
        "excel": excel, "sources": sources, "catalog": catalog,
    }
