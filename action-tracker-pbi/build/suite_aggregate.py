"""Aggregate extracted Reporting Suite data for the HTML app and model summary.

All aggregations use single-pass dictionaries or Counters. No nested scans over
the full sales, calls or login lists.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime

from suite_common import num, require


def _pct(part, total):
    return round(part / total, 4) if total else 0


# ---------------------------------------------------------------------------
# Actions summary from existing Action Tracker data
# ---------------------------------------------------------------------------
def is_email_fact(f: dict) -> bool:
    activity = str(f.get("ActivityType") or "").lower()
    flag = str(f.get("IsEmailActivityRaw") or "").lower()
    status = str(f.get("EmailStatus") or "").strip()
    return "email" in activity or flag in {"yes", "true", "1"} or bool(status)


def has_note_fact(f: dict) -> bool:
    activity = str(f.get("ActivityType") or "").lower()
    if "email" in activity or "mvgo" in activity:
        return False
    note = str(f.get("FactNoteText") or "").strip()
    return bool(note) or "note" in activity


def compute_actions(base: dict) -> dict:
    facts = base["facts"]
    facts3 = base["facts3"]
    audits = base["audits"]
    audit_changes = base["audit_changes"]
    org_by_rep = base["org_by_rep"]

    fact_ids = {f["FactRecordID"] for f in facts}
    audit_by_fact = defaultdict(list)
    for a in audits:
        audit_by_fact[a["FactRecordID"]].append(a)
    audit_days = {}
    for fid, rows in audit_by_fact.items():
        dates = sorted(r["createdon"] for r in rows)
        d0 = datetime.fromisoformat(dates[0].replace("Z", "+00:00"))
        d1 = datetime.fromisoformat(dates[-1].replace("Z", "+00:00"))
        audit_days[fid] = (d1.date() - d0.date()).days

    total = len(facts)
    with_audit = sum(1 for f in facts if f["FactRecordID"] in audit_by_fact)
    with_finish = sum(1 for f in facts if (f.get("FactEffectiveAction") or "").strip())
    avg_days = [audit_days[f["FactRecordID"]] for f in facts if f["FactRecordID"] in audit_days]
    audit_rows = len(audits)
    matched = sum(1 for a in audits if a["FactRecordID"] in fact_ids)
    upcoming = len(facts3)
    upcoming_with = sum(1 for f in facts3 if f["FactRecordID"] in audit_by_fact)

    by_dept = defaultdict(lambda: {"total": 0, "audited": 0, "finish": 0})
    by_type = defaultdict(lambda: {"total": 0, "audited": 0, "emails": 0, "notes": 0})
    by_action = defaultdict(lambda: {"total": 0, "audited": 0, "finish": 0, "emails": 0, "notes": 0, "completed": 0})
    by_tag = defaultdict(lambda: {"total": 0, "audited": 0, "emails": 0, "notes": 0})
    by_effective = Counter()
    by_effective_audited = Counter()
    by_rep = defaultdict(lambda: {"total": 0, "audited": 0, "finish": 0, "emails": 0, "notes": 0, "upcoming": 0, "days": []})
    emails_sent = 0
    notes_saved = 0
    completed_count = 0
    in_progress_count = 0
    pending_count = 0
    for f in facts:
        org_row = org_by_rep.get(f["AccountRep"], {})
        dept = org_row.get("Department", "Unassigned")
        rep = f["AccountRep"]
        audited = f["FactRecordID"] in audit_by_fact
        effective = (f.get("FactEffectiveAction") or "").strip()
        finish = bool(effective)
        email = is_email_fact(f)
        note = has_note_fact(f)
        action = f["FactAction"]
        tag = (f.get("FactActionFromNoteTag") or "").strip() or "(Blank)"
        emails_sent += int(email)
        notes_saved += int(note)
        completed_count += int(effective == "Completed")
        in_progress_count += int(effective == "In Progress")
        pending_count += int(effective == "Pending")
        by_effective[effective or "(Blank)"] += 1
        by_effective_audited[effective or "(Blank)"] += int(audited)
        by_action[action]["total"] += 1
        by_action[action]["audited"] += int(audited)
        by_action[action]["finish"] += int(finish)
        by_action[action]["emails"] += int(email)
        by_action[action]["notes"] += int(note)
        by_action[action]["completed"] += int(effective == "Completed")
        by_tag[tag]["total"] += 1
        by_tag[tag]["audited"] += int(audited)
        by_tag[tag]["emails"] += int(email)
        by_tag[tag]["notes"] += int(note)
        by_dept[dept]["total"] += 1
        by_dept[dept]["audited"] += int(audited)
        by_dept[dept]["finish"] += int(finish)
        by_type[f["ActivityType"]]["total"] += 1
        by_type[f["ActivityType"]]["audited"] += int(audited)
        by_type[f["ActivityType"]]["emails"] += int(email)
        by_type[f["ActivityType"]]["notes"] += int(note)
        by_rep[rep]["total"] += 1
        by_rep[rep]["audited"] += int(audited)
        by_rep[rep]["finish"] += int(finish)
        by_rep[rep]["emails"] += int(email)
        by_rep[rep]["notes"] += int(note)
        if f["FactRecordID"] in audit_days:
            by_rep[rep]["days"].append(audit_days[f["FactRecordID"]])
    for f in facts3:
        by_rep[f["AccountRep"]]["upcoming"] += 1

    rep_rows = []
    for rep, v in by_rep.items():
        org_row = org_by_rep.get(rep, {})
        rep_rows.append({
            "Rep": rep, "Department": org_row.get("Department", "Unassigned"),
            "Manager": org_row.get("Manager", "Unassigned"),
            "SRManager": org_row.get("SR Manager", "Unassigned"),
            "Total": v["total"], "Audited": v["audited"], "Finish": v["finish"],
            "Emails": v["emails"], "Notes": v["notes"],
            "Upcoming": v["upcoming"], "AuditCoverage": _pct(v["audited"], v["total"]),
            "FinishCoverage": _pct(v["finish"], v["total"]),
            "AvgDays": round(sum(v["days"]) / len(v["days"]), 1) if v["days"] else 0,
        })
    rep_rows.sort(key=lambda r: r["Total"], reverse=True)

    field_labels = {
        "cr714_action": "Action", "cr714_actionfromnotetag": "Action Tag",
        "cr714_effectiveaction": "Effective Action",
    }
    field_counts = Counter(field_labels.get(c["Field"], c["Field"]) for c in audit_changes)
    upcoming_months = Counter(f["HorizonMonth"] for f in facts3)
    changed_actions = len({c["FactRecordID"] for c in audit_changes})

    return {
        "total": total, "withAudit": with_audit, "withoutAudit": total - with_audit,
        "totalAssigned": total, "emailsSent": emails_sent, "notesSaved": notes_saved,
        "completed": completed_count, "inProgress": in_progress_count, "pending": pending_count,
        "auditCoverage": _pct(with_audit, total), "withFinish": with_finish,
        "finishCoverage": _pct(with_finish, total),
        "avgDays": round(sum(avg_days) / len(avg_days), 1) if avg_days else 0,
        "activeReps": len(by_rep), "avgPerRep": round(total / len(by_rep), 1) if by_rep else 0,
        "auditRows": audit_rows, "matched": matched, "missing": audit_rows - matched,
        "matchRate": _pct(matched, audit_rows),
        "changeEvents": len(audit_changes), "changedActions": changed_actions,
        "upcoming": upcoming, "upcomingWithAudit": upcoming_with,
        "upcomingWithoutAudit": upcoming - upcoming_with,
        "upcomingCoverage": _pct(upcoming_with, upcoming),
        "upcomingShare": _pct(upcoming, total),
        "byDept": [
            {"name": k, "total": v["total"], "audited": v["audited"], "finish": v["finish"],
             "coverage": _pct(v["audited"], v["total"])}
            for k, v in sorted(by_dept.items(), key=lambda kv: -kv[1]["total"])
        ],
        "byType": [
            {"name": k, "total": v["total"], "audited": v["audited"],
             "emails": v["emails"], "notes": v["notes"],
             "coverage": _pct(v["audited"], v["total"])}
            for k, v in sorted(by_type.items(), key=lambda kv: -kv[1]["total"])
        ],
        "byAction": [
            {"name": k, "total": v["total"], "audited": v["audited"], "finish": v["finish"],
             "emails": v["emails"], "notes": v["notes"], "completed": v["completed"],
             "coverage": _pct(v["audited"], v["total"]), "finishCoverage": _pct(v["finish"], v["total"])}
            for k, v in sorted(by_action.items(), key=lambda kv: -kv[1]["total"])
        ],
        "byTag": [
            {"name": k, "total": v["total"], "audited": v["audited"],
             "emails": v["emails"], "notes": v["notes"], "coverage": _pct(v["audited"], v["total"])}
            for k, v in sorted(by_tag.items(), key=lambda kv: -kv[1]["total"])
        ],
        "byEffective": [
            {"name": k, "total": v, "coverage": _pct(by_effective_audited[k], v)}
            for k, v in by_effective.most_common()
        ],
        "byRep": rep_rows,
        "fields": [{"name": k, "count": v} for k, v in field_counts.most_common()],
        "upcomingMonths": [{"name": k, "count": v} for k, v in sorted(upcoming_months.items())],
    }


# ---------------------------------------------------------------------------
# Sales
# ---------------------------------------------------------------------------
def build_sales_section(extracted: dict) -> dict:
    base = extracted["base"]
    sales = extracted["sales"]
    rows = sales["sales_rows"]
    org_by_rep = base["org_by_rep"]
    account_names = dict(base["account_names"])
    for c in sales["customers"]:
        account_names[c["Account Number"]] = c["Account Name"]
    item_by_id = sales["item_by_id"]

    monthly = defaultdict(lambda: {"sales": 0.0, "gp": 0.0, "orders": 0})
    by_rep = defaultdict(lambda: {"sales": 0.0, "gp": 0.0, "orders": 0, "accounts": set()})
    by_group = defaultdict(lambda: {"sales": 0.0, "gp": 0.0})
    by_action = defaultdict(lambda: {"sales": 0.0, "gp": 0.0, "orders": 0})
    by_status = defaultdict(lambda: {"sales": 0.0, "gp": 0.0, "orders": 0})
    detail = defaultdict(lambda: {"sales": 0.0, "gp": 0.0, "orders": 0})
    total_sales = total_gp = 0.0
    accounts_seen = set()
    reps_seen = set()
    items_seen = set()

    for r in rows:
        s = num(r["Sales"])
        gp = num(r["GrossProfit"])
        month = r["InvoiceMonth"]
        acct = r["OrderAccount"]
        rep = r["SalesRep"]
        action = r["Action"]
        status = r["Status"]
        item_id = r["ItemID"]
        item = item_by_id.get(item_id, {})
        group = item.get("Item Group") or "Unclassified"
        total_sales += s
        total_gp += gp
        accounts_seen.add(acct)
        reps_seen.add(rep)
        items_seen.add(item_id)
        m = monthly[month]
        m["sales"] += s
        m["gp"] += gp
        m["orders"] += 1
        rp = by_rep[rep]
        rp["sales"] += s
        rp["gp"] += gp
        rp["orders"] += 1
        rp["accounts"].add(acct)
        gr = by_group[group]
        gr["sales"] += s
        gr["gp"] += gp
        ac = by_action[action]
        ac["sales"] += s
        ac["gp"] += gp
        ac["orders"] += 1
        st = by_status[status]
        st["sales"] += s
        st["gp"] += gp
        st["orders"] += 1
        d = detail[(month, acct, rep, action, status, group)]
        d["sales"] += s
        d["gp"] += gp
        d["orders"] += 1

    orders_total = len(rows)
    sales_summary = {
        "sales": round(total_sales, 2), "gp": round(total_gp, 2),
        "margin": _pct(total_gp, total_sales), "orders": orders_total,
        "accounts": len(accounts_seen),
        "avgOrder": round(total_sales / orders_total, 2) if orders_total else 0,
        "windowStart": sales["sales_start"].isoformat(),
        "windowEnd": sales["sales_end"].isoformat(),
        "reps": len(reps_seen), "items": len(items_seen),
    }

    sales_monthly = [
        {"month": k, "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
         "margin": _pct(v["gp"], v["sales"]), "orders": v["orders"]}
        for k, v in sorted(monthly.items())
    ]
    sales_by_rep = sorted(
        [
            {"rep": k, "group": org_by_rep.get(k, {}).get("Department", "Sales"),
             "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
             "margin": _pct(v["gp"], v["sales"]), "orders": v["orders"],
             "accounts": len(v["accounts"])}
            for k, v in by_rep.items()
        ],
        key=lambda r: (-r["sales"], r["rep"]),
    )
    sales_by_item = sorted(
        [
            {"group": k, "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
             "margin": _pct(v["gp"], v["sales"])}
            for k, v in by_group.items()
        ],
        key=lambda r: (-r["sales"], r["group"]),
    )
    sales_by_action = sorted(
        [
            {"action": k, "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
             "margin": _pct(v["gp"], v["sales"]), "orders": v["orders"]}
            for k, v in by_action.items()
        ],
        key=lambda r: (-r["sales"], r["action"]),
    )
    sales_by_status = sorted(
        [
            {"status": k, "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
             "margin": _pct(v["gp"], v["sales"]), "orders": v["orders"]}
            for k, v in by_status.items()
        ],
        key=lambda r: (-r["sales"], r["status"]),
    )
    sales_detail = [
        {
            "month": k[0], "account": k[1], "accountName": account_names.get(k[1], k[1]),
            "rep": k[2], "action": k[3], "status": k[4], "itemGroup": k[5],
            "sales": round(v["sales"], 2), "gp": round(v["gp"], 2),
            "margin": _pct(v["gp"], v["sales"]), "orders": v["orders"],
        }
        for k, v in detail.items()
    ]
    sales_detail.sort(key=lambda r: (-r["sales"], r["month"], r["account"], r["rep"], r["action"], r["status"], r["itemGroup"]))

    require(len(sales_monthly) == 12, "Sales must have 12 monthly buckets")
    require(sales_monthly[0]["month"] == "2025-12" and sales_monthly[-1]["month"] == "2026-11",
            "Sales monthly window must be Dec 2025 to Nov 2026")
    require(abs(sum(m["sales"] for m in sales_monthly) - sales_summary["sales"]) < 0.05,
            "Sales monthly total does not reconcile")
    require(abs(sum(d["sales"] for d in sales_detail) - sales_summary["sales"]) < 0.05,
            "Sales detail total does not reconcile")
    require(set(reps_seen) <= set(org_by_rep), "Sales rep is missing from the org hierarchy")

    return {
        "summary": sales_summary, "monthly": sales_monthly, "byRep": sales_by_rep,
        "byItemGroup": sales_by_item, "byAction": sales_by_action, "byStatus": sales_by_status,
        "detail": sales_detail,
    }


# ---------------------------------------------------------------------------
# Calls
# ---------------------------------------------------------------------------
def build_calls_section(extracted: dict) -> dict:
    hub = extracted["hub"]
    rows = hub["calls_rows"]
    total = duration = 0
    inbound = outbound = established = missed = no_answer = 0
    reps = set()
    months = set()
    monthly = defaultdict(lambda: {"calls": 0, "minutes": 0.0})
    by_rep = defaultdict(lambda: {
        "calls": 0, "minutes": 0.0, "inbound": 0, "outbound": 0, "established": 0,
    })
    by_direction = Counter()
    by_result = Counter()
    detail = defaultdict(lambda: {"calls": 0, "minutes": 0.0})

    for r in rows:
        calls = int(num(r["Calls"]))
        minutes = num(r["DurationMinutes"])
        rep = r["RepName"]
        direction = r["Direction"]
        result = r["Result"]
        month = r["CallMonth"]
        total += calls
        duration += minutes
        reps.add(rep)
        months.add(month)
        if direction == "Inbound":
            inbound += calls
        elif direction == "Outbound":
            outbound += calls
        if result == "Established":
            established += calls
        elif result == "Missed":
            missed += calls
        elif result == "No Answer":
            no_answer += calls
        m = monthly[month]
        m["calls"] += calls
        m["minutes"] += minutes
        rp = by_rep[rep]
        rp["calls"] += calls
        rp["minutes"] += minutes
        if direction == "Inbound":
            rp["inbound"] += calls
        elif direction == "Outbound":
            rp["outbound"] += calls
        if result == "Established":
            rp["established"] += calls
        by_direction[direction] += calls
        by_result[result] += calls
        d = detail[(rep, direction, result)]
        d["calls"] += calls
        d["minutes"] += minutes

    summary = {
        "calls": total, "inbound": inbound, "outbound": outbound,
        "established": established, "missed": missed, "noAnswer": no_answer,
        "answerRate": _pct(established, total),
        "avgMinutes": round(duration / total, 2) if total else 0,
        "reps": len(reps), "windowStart": min(months) if months else "",
        "windowEnd": max(months) if months else "",
    }
    calls_monthly = [
        {"month": k, "calls": v["calls"], "minutes": round(v["minutes"], 1)}
        for k, v in sorted(monthly.items())
    ]
    calls_by_rep = [
        {"rep": k, "calls": v["calls"], "minutes": round(v["minutes"], 1),
         "avgMinutes": round(v["minutes"] / v["calls"], 2) if v["calls"] else 0,
         "inbound": v["inbound"], "outbound": v["outbound"], "established": v["established"]}
        for k, v in sorted(by_rep.items(), key=lambda kv: (-kv[1]["calls"], kv[0]))
    ]
    hour_totals = Counter()
    for r in hub["call_hours"]:
        hour_totals[int(r["CallHour"])] += int(num(r["Calls"]))
    require(sum(hour_totals.values()) == total, "Call Hours total does not reconcile with Calls")
    calls_by_hour = [{"hour": h, "calls": hour_totals[h]} for h in sorted(hour_totals)]
    calls_by_direction = [{"name": k, "calls": v} for k, v in by_direction.most_common()]
    calls_by_result = [{"name": k, "calls": v} for k, v in by_result.most_common()]
    calls_detail = [
        {"rep": k[0], "direction": k[1], "result": k[2], "calls": v["calls"],
         "durationMinutes": round(v["minutes"], 1)}
        for k, v in sorted(detail.items())
    ]
    return {
        "summary": summary, "monthly": calls_monthly, "byRep": calls_by_rep,
        "byHour": calls_by_hour, "byDirection": calls_by_direction,
        "byResult": calls_by_result, "detail": calls_detail,
    }


# ---------------------------------------------------------------------------
# Logins
# ---------------------------------------------------------------------------
def build_logins_section(extracted: dict) -> dict:
    logins = extracted["logins"]
    rows = logins["logins_2026"]
    latest_date = logins["latest_login_date"]
    latest_day_rows = sorted(
        (r for r in rows if r.get("IsLatestDay")),
        key=lambda r: r["AgentName"],
    )

    total_hours = 0.0
    latest_hours = 0.0
    agents = set()
    short = extended = 0
    short_latest = extended_latest = 0
    shift_totals = defaultdict(lambda: {"rows": 0, "hours": 0.0})
    agent_totals = defaultdict(lambda: {"rows": 0, "hours": 0.0})
    for r in rows:
        hours = num(r["HoursWorked"])
        require(0 <= hours <= 24, f"Unrealistic login hours for {r.get('AgentName')}: {hours}")
        total_hours += hours
        agents.add(r["AgentName"])
        if r["ShiftFlag"] == "Short":
            short += 1
        elif r["ShiftFlag"] == "Extended":
            extended += 1
        sh = shift_totals[r["ShiftFlag"]]
        sh["rows"] += 1
        sh["hours"] += hours
        ag = agent_totals[r["AgentName"]]
        ag["rows"] += 1
        ag["hours"] += hours
        if r.get("IsLatestDay"):
            latest_hours += hours
            if r["ShiftFlag"] == "Short":
                short_latest += 1
            elif r["ShiftFlag"] == "Extended":
                extended_latest += 1

    avg_hours = round(total_hours / max(1, len(rows)), 2)
    avg_latest = round(latest_hours / max(1, len(latest_day_rows)), 2)
    require(4 <= avg_hours <= 16, f"2026 average login hours look wrong: {avg_hours}")
    require(4 <= avg_latest <= 16, f"Latest-day average login hours look wrong: {avg_latest}")
    latest_agents = {r["AgentName"] for r in latest_day_rows}

    summary = {
        "latestDate": latest_date,
        "loggedInLatestDay": len(latest_agents),
        "rowsLatestDay": len(latest_day_rows),
        "agents2026": len(agents),
        "rows2026": len(rows),
        "avgHours": avg_hours,
        "avgHoursLatestDay": avg_latest,
        "shortShifts": short,
        "extendedShifts": extended,
        "shortLatestDay": short_latest,
        "extendedLatestDay": extended_latest,
        "firstLoginLatestDay": min((r["LoginTime"] for r in latest_day_rows if r["LoginTime"]), default=""),
        "lastLogoutLatestDay": max((r["LogoutTime"] for r in latest_day_rows if r["LogoutTime"]), default=""),
    }
    login_latest_day = [
        {"agent": r["AgentName"], "login": r["LoginTime"], "logout": r["LogoutTime"],
         "hours": r["HoursWorked"], "shift": r["ShiftFlag"],
         "status": "Clocked in" if not r["LogoutTime"] else "Clocked out"}
        for r in latest_day_rows
    ]
    login_by_shift = [
        {"shift": k, "rows": v["rows"], "avgHours": round(v["hours"] / max(1, v["rows"]), 2)}
        for k, v in sorted(shift_totals.items(), key=lambda kv: (-kv[1]["hours"], kv[0]))
    ]
    login_top_agents = [
        {"agent": k, "days": v["rows"], "hours": round(v["hours"], 1),
         "avgHours": round(v["hours"] / v["rows"], 2) if v["rows"] else 0}
        for k, v in sorted(agent_totals.items(), key=lambda kv: (-kv[1]["hours"], kv[0]))[:15]
    ]
    return {
        "summary": summary, "latestDay": login_latest_day,
        "monthly": logins["login_monthly"], "byShift": login_by_shift,
        "topAgents": login_top_agents,
    }


# ---------------------------------------------------------------------------
# Logistics, Leads and Workforce
# ---------------------------------------------------------------------------
def build_logistics_section(hub: dict) -> dict:
    rows = hub["logistics_rows"]
    total = len(rows)
    status_counts = Counter(r["Status"] for r in rows)
    issue_counts = Counter(r["IssueType"] for r in rows)
    rep_counts = Counter(r["Rep"] for r in rows)
    month_counts = Counter(r["LogMonth"] for r in rows)
    summary = {
        "logs": total,
        "completed": sum(1 for r in rows if r["Status"] == "Completed"),
        "escalated": sum(1 for r in rows if "Escalated" in r["Status"]),
        "sentBack": sum(1 for r in rows if r["Status"] == "Sent Back"),
        "avgHours": round(sum(r["CompletionHours"] for r in rows) / max(1, total), 1),
        "coachingOpps": sum(1 for r in rows if r["CoachingOpp"].lower() == "true"),
        "windowStart": min(r["LogDate"] for r in rows),
        "windowEnd": max(r["LogDate"] for r in rows),
    }
    return {
        "summary": summary,
        "byStatus": [{"name": k, "count": v} for k, v in status_counts.most_common()],
        "byIssue": [{"name": k, "count": v} for k, v in issue_counts.most_common(8)],
        "byRep": [{"rep": k, "count": v} for k, v in rep_counts.most_common(12)],
        "monthly": [{"month": k, "count": month_counts[k]} for k in sorted(month_counts)],
        "recent": [
            {k: r[k] for k in ["LogDate", "Rep", "AccountNumber", "Status", "IssueType", "Warehouse", "CompletionHours", "Description"]}
            for r in rows[:20]
        ],
    }


def build_leads_section(hub: dict) -> dict:
    rows = hub["leads_rows"]
    total = converted = quotes = large_opps = 0
    by_rep = defaultdict(lambda: {"leads": 0, "converted": 0, "quotes": 0})
    by_region = Counter()
    reps = set()
    for r in rows:
        leads = int(num(r["Leads"]))
        total += leads
        reps.add(r["AssignedRep"])
        region = r["Region"]
        by_region[region] += leads
        rp = by_rep[r["AssignedRep"]]
        rp["leads"] += leads
        if r["Converted"]:
            converted += leads
            rp["converted"] += leads
        if r["Quote"]:
            quotes += leads
            rp["quotes"] += leads
        if r["LargeOpp"]:
            large_opps += leads
    summary = {
        "leads": total, "converted": converted, "quotes": quotes,
        "largeOpps": large_opps, "conversionRate": _pct(converted, total),
        "reps": len(reps),
    }
    return {
        "summary": summary,
        "byRep": [
            {"rep": k, "leads": v["leads"], "converted": v["converted"], "quotes": v["quotes"]}
            for k, v in sorted(by_rep.items(), key=lambda kv: (-kv[1]["leads"], kv[0]))[:15]
        ],
        "byRegion": [{"name": k, "leads": v} for k, v in by_region.most_common()],
        "recent": hub["leads_recent"],
    }


def build_workforce_section(extracted: dict) -> dict:
    hub = extracted["hub"]
    excel = extracted["excel"]

    employees = hub["employees"]
    dept_counts = Counter()
    manager_counts = Counter()
    employee_summary = {
        "total": len(employees),
        "active": sum(1 for r in employees if r["Status"] == "Active"),
        "inactive": sum(1 for r in employees if r["Status"] == "Inactive"),
        "departments": len({r["Department"] for r in employees if r["Department"] != "Unassigned"}),
        "managers": len({r["Manager"] for r in employees if r["Manager"] != "Unassigned"}),
    }
    for r in employees:
        if r["Department"] != "Unassigned":
            dept_counts[r["Department"]] += 1
        if r["Manager"] != "Unassigned":
            manager_counts[r["Manager"]] += 1
    employees_section = {
        "summary": employee_summary,
        "byDept": [{"name": k, "count": v} for k, v in dept_counts.most_common(12)],
        "byManager": [{"name": k, "count": v} for k, v in manager_counts.most_common(10)],
        "sample": [
            {k: r[k] for k in ["Employee Name", "Status", "Department", "Title", "Manager", "SR Manager", "Shift", "Location"]}
            for r in employees[:40]
        ],
    }

    timeoff_rows = excel["timeoff_rows"]
    approved = sum(1 for r in timeoff_rows if r["ManagerApproval"].lower() == "yes")
    completed = sum(1 for r in timeoff_rows if r["Completed"].lower() == "yes")
    leave_counts = Counter(r["LeaveType"] for r in timeoff_rows)
    tdept_counts = Counter(r["Department"] for r in timeoff_rows)
    tmonth_counts = Counter((r["CreatedOn"] or "")[:7] for r in timeoff_rows)
    timeoff_section = {
        "summary": {
            "requests": len(timeoff_rows),
            "ptoHours": round(sum(r["PTOHours"] for r in timeoff_rows), 1),
            "approved": approved, "completed": completed,
            "approvalRate": _pct(approved, len(timeoff_rows)),
            "windowStart": min((r["CreatedOn"] or "")[:10] for r in timeoff_rows),
            "windowEnd": max((r["CreatedOn"] or "")[:10] for r in timeoff_rows),
        },
        "byLeave": [{"name": k, "count": v} for k, v in leave_counts.most_common(10)],
        "byDept": [{"name": k, "count": v} for k, v in tdept_counts.most_common(10)],
        "monthly": [{"month": k, "count": tmonth_counts[k]} for k in sorted(tmonth_counts)],
        "recent": [
            {k: r[k] for k in ["CreatedOn", "EmployeeName", "Department", "LeaveType", "PTOHours", "ManagerApproval", "Completed"]}
            for r in timeoff_rows[:20]
        ],
    }

    approvals = excel["approvals"]
    approvals_summary = {
        "total": len(approvals),
        "approved": sum(1 for r in approvals if "Approved" in r["Result"]),
        "completed": sum(1 for r in approvals if r["Status"] == "Completed"),
        "pending": sum(1 for r in approvals if r["Status"] != "Completed"),
        "approvalRate": _pct(sum(1 for r in approvals if "Approved" in r["Result"]), len(approvals)),
    }
    approvals_section = {
        "summary": approvals_summary,
        "recent": [
            {k: r[k] for k in ["CreatedOn", "CompletedOn", "OwnerName", "Status", "Result", "Priority", "RequestType"]}
            for r in approvals[:20]
        ],
    }

    reviews = excel["reviews"]
    reviews_summary = {
        "total": len(reviews),
        "exceeds": sum(1 for r in reviews if r["OverallRating"].lower() == "exceeds"),
        "meets": sum(1 for r in reviews if r["OverallRating"].lower() == "meets"),
        "outboundCalls": int(sum(r["OutboundCalls"] for r in reviews)),
        "avgOutbound": round(sum(r["OutboundCalls"] for r in reviews) / max(1, len(reviews)), 0),
    }
    reviews_section = {
        "summary": reviews_summary,
        "list": [
            {k: r[k] for k in ["EmployeeName", "ReviewDate", "ReviewType", "Department", "JobTitle", "Manager", "OverallRating", "OutboundCalls", "ApprovalStatus"]}
            for r in reviews
        ],
    }

    mvgo_rows = excel["mvgo_rows"]
    mvgo_action = Counter(r["RequestedAction"] for r in mvgo_rows)
    mvgo_concern = Counter(r.get("PrimaryConcern") or r["Concern"] for r in mvgo_rows)
    mvgo_category = Counter(r.get("PrimaryCategory") or "Unspecified" for r in mvgo_rows)
    mvgo_month = Counter(r.get("RequestMonth") or "" for r in mvgo_rows)
    mvgo_rep = defaultdict(lambda: {"requests": 0, "actions": 0, "notes": 0})
    for r in mvgo_rows:
        rep = r["EmployeeName"]
        mvgo_rep[rep]["requests"] += 1
        mvgo_rep[rep]["actions"] += int((r["RequestedAction"] or "Unspecified") != "Unspecified")
        mvgo_rep[rep]["notes"] += int(bool((r.get("Notes") or "").strip()))
    mvgo_notes = sum(1 for r in mvgo_rows if (r.get("Notes") or "").strip())
    mvgo_section = {
        "summary": {
            "requests": len(mvgo_rows),
            "reps": len({r["EmployeeName"] for r in mvgo_rows}),
            "accounts": len({r["Company"] for r in mvgo_rows if r.get("Company") and r["Company"] != "Unassigned"}),
            "notesSaved": mvgo_notes,
            "notesRate": _pct(mvgo_notes, len(mvgo_rows)),
            "actionRequests": sum(1 for r in mvgo_rows if (r["RequestedAction"] or "Unspecified") != "Unspecified"),
            "categoryRequests": sum(1 for r in mvgo_rows if (r["CategoryOpportunity"] or "").strip()),
            "pricingConcerns": sum(1 for r in mvgo_rows if "pricing" in (r["Concern"] or "").lower()),
            "completed": sum(1 for r in mvgo_rows if r["CompletionTime"]),
            "active": sum(1 for r in mvgo_rows if r["Status"] == "Active"),
            "windowStart": min((r["RequestDate"] or "")[:10] for r in mvgo_rows),
            "windowEnd": max((r["RequestDate"] or "")[:10] for r in mvgo_rows),
        },
        "byAction": [{"name": k, "count": v} for k, v in mvgo_action.most_common(10)],
        "byConcern": [{"name": k, "count": v} for k, v in mvgo_concern.most_common(10)],
        "byCategory": [{"name": k, "count": v} for k, v in mvgo_category.most_common(10)],
        "byMonth": [{"name": k, "count": v} for k, v in sorted(mvgo_month.items())],
        "byRep": [
            {"name": k, "requests": v["requests"], "actions": v["actions"], "notes": v["notes"]}
            for k, v in sorted(mvgo_rep.items(), key=lambda kv: -kv[1]["requests"])[:20]
        ],
        "recent": [
            {k: r.get(k) for k in ["RequestDate", "EmployeeName", "Company", "RequestedAction", "PrimaryConcern", "Status"]}
            for r in mvgo_rows[:20]
        ],
    }

    pros_rows = excel["pros_rows"]
    pros_action = Counter(r["Action"] for r in pros_rows)
    pros_rep = Counter(r["Rep"] for r in pros_rows)
    pros_section = {
        "summary": {
            "accounts": len(pros_rows),
            "reps": len({r["Rep"] for r in pros_rows}),
            "actions": len({r["Action"] for r in pros_rows}),
            "windowStart": min((r["CreatedOn"] or "")[:10] for r in pros_rows),
            "windowEnd": max((r["CreatedOn"] or "")[:10] for r in pros_rows),
        },
        "byAction": [{"name": k, "count": v} for k, v in pros_action.most_common(10)],
        "byRep": [{"name": k, "count": v} for k, v in pros_rep.most_common(12)],
        "recent": [
            {k: r[k] for k in ["CreatedOn", "AccountNumber", "AccountName", "Rep", "Action", "HelpStatus", "FollowUp"]}
            for r in pros_rows[:20]
        ],
    }

    return {
        "employees": employees_section, "timeOff": timeoff_section,
        "approvals": approvals_section, "reviews": reviews_section,
        "mvgo": mvgo_section, "prospecting": pros_section,
    }


# ---------------------------------------------------------------------------
# Assemble HTML app data
# ---------------------------------------------------------------------------
def build_html_data(extracted: dict) -> tuple[dict, dict]:
    base = extracted["base"]
    sales = extracted["sales"]
    logins = extracted["logins"]
    hub = extracted["hub"]
    excel = extracted["excel"]
    sources = extracted["sources"]
    catalog = extracted["catalog"]

    actions = compute_actions(base)
    sales_section = build_sales_section(extracted)
    calls_section = build_calls_section(extracted)
    logins_section = build_logins_section(extracted)
    logistics_section = build_logistics_section(hub)
    leads_section = build_leads_section(hub)
    workforce_section = build_workforce_section(extracted)

    latest_login_date = logins["latest_login_date"]
    html_data = {
        "meta": {
            "label": "LOCAL TEST DATA - SYNTHETIC SALES + SOURCE EXTRACTS",
            "generatedAt": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
            "dataAsOf": latest_login_date,
            "refreshMinutes": 5,
            "refreshMs": 300000,
            "salesWindow": {
                "start": sales["sales_start"].isoformat(),
                "end": sales["sales_end"].isoformat(),
            },
            "notes": [
                "Sales are synthetic 12-month local test rows built from the Employee HUB sales schema and relationships because the source sales tables are live connections with no local cache.",
                "Login/Logout, calls, logistics, leads and employees come from local extracts of the supplied PBIX files.",
                "Time Off, Approvals, Performance Reviews, MVGO and Prospecting come from the supplied Excel examples.",
                "Garage and Avaya pages, fields and measures are cataloged from the supplied PBIX files. No live service calls.",
            ],
        },
        "overview": {
            "totalActions": actions["total"], "auditCoverage": actions["auditCoverage"],
            "sales": sales_section["summary"]["sales"], "margin": sales_section["summary"]["margin"],
            "calls": calls_section["summary"]["calls"],
            "loggedInLatestDay": logins_section["summary"]["loggedInLatestDay"],
            "latestLoginDate": latest_login_date,
            "activeEmployees": workforce_section["employees"]["summary"]["active"],
            "logistics": logistics_section["summary"]["logs"],
            "leads": leads_section["summary"]["leads"], "upcoming": actions["upcoming"],
        },
        "actions": actions,
        "sales": sales_section,
        "calls": calls_section,
        "logins": logins_section,
        "logistics": logistics_section,
        "leads": leads_section,
        "workforce": workforce_section,
        "sources": sources,
        "reportCatalog": catalog,
    }

    summary = {
        "sales": len(sales["sales_rows"]), "customers": len(sales["customers"]),
        "items": len(sales["items"]), "calendar": len(sales["calendar"]),
        "logins2026": len(logins["logins_2026"]), "loginMonthly": len(logins["login_monthly"]),
        "latestLoginDate": latest_login_date,
        "callsAgg": len(hub["calls_rows"]), "callHoursAgg": len(hub["call_hours"]),
        "logistics": len(hub["logistics_rows"]), "leads": len(hub["leads_rows"]),
        "employees": len(hub["employees"]), "timeOff": len(excel["timeoff_rows"]),
        "approvals": len(excel["approvals"]), "reviews": len(excel["reviews"]),
        "mvgo": len(excel["mvgo_rows"]), "prospecting": len(excel["pros_rows"]),
        "sources": len(sources), "reportCatalog": len(catalog),
        "htmlBytes": 0,
        "salesTotal": sales_section["summary"]["sales"],
        "salesGP": sales_section["summary"]["gp"],
        "salesMargin": sales_section["summary"]["margin"],
        "callsTotal": calls_section["summary"]["calls"],
        "loggedInLatestDay": logins_section["summary"]["loggedInLatestDay"],
        "avgHours": logins_section["summary"]["avgHours"],
        "avgHoursLatestDay": logins_section["summary"]["avgHoursLatestDay"],
        "actionAvgDays": actions["avgDays"],
    }
    return html_data, summary
