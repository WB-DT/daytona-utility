"""Generate deterministic local test data for the Action Tracker Power BI report.

The shape matches the semantic model tables so the same data can be used for:
- local PBIP model refresh / Desktop screenshots
- the local Power BI-style shelf app
- the Playwright demo

All names, accounts and audit rows are synthetic. Dates anchor on 2026-12-16.
No real Dataverse records are read or written.
"""
from __future__ import annotations

import json
import random
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "test-data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

TODAY = date(2026, 12, 16)
WINDOW_START = date(2026, 12, 1)
WINDOW_END = date(2027, 3, 1)
RNG = random.Random(16122026)
NAMESPACE = uuid.UUID("8a2c1d2e-52f6-4d16-9a8b-6f3d2e7c9a10")

ORG = [
    {"Rep": "Maya Chen", "Manager": "Jordan Lee", "SR Manager": "Priya Shah", "Department": "Sales"},
    {"Rep": "Liam Ortiz", "Manager": "Jordan Lee", "SR Manager": "Priya Shah", "Department": "Sales"},
    {"Rep": "Sofia Patel", "Manager": "Jordan Lee", "SR Manager": "Priya Shah", "Department": "Retention"},
    {"Rep": "Noah Williams", "Manager": "Casey Morgan", "SR Manager": "Priya Shah", "Department": "Retention"},
    {"Rep": "Ava Thompson", "Manager": "Casey Morgan", "SR Manager": "Priya Shah", "Department": "Growth"},
    {"Rep": "Ethan Brooks", "Manager": "Casey Morgan", "SR Manager": "Priya Shah", "Department": "Growth"},
    {"Rep": "Mia Rodriguez", "Manager": "Avery Cole", "SR Manager": "Dana Kim", "Department": "Sales"},
    {"Rep": "Lucas Grant", "Manager": "Avery Cole", "SR Manager": "Dana Kim", "Department": "Retention"},
]
REPS = [row["Rep"] for row in ORG]
ACCOUNTS = [f"C91{i:05d}" for i in range(1, 41)]
ACTIVITY_TYPES = ["Email", "Call", "Meeting", "Task"]
ACTIVITY_WEIGHTS = [0.42, 0.25, 0.19, 0.14]
ACTIONS = ["Follow Up", "Send Quote", "Schedule Review", "Renew Contract", "Escalate Issue"]
ACTION_WEIGHTS = [0.30, 0.22, 0.20, 0.18, 0.10]
EFFECTIVE = ["Completed", "In Progress", "Pending", ""]
EFFECTIVE_WEIGHTS = [0.56, 0.24, 0.12, 0.08]
AUDIT_USERS = ["Matt Bleakley", "Jordan Lee", "Priya Shah", "Casey Morgan", "Dana Kim", "System Integration"]
FIELD_NAMES = ["cr714_action", "cr714_actionfromnotetag", "cr714_effectiveaction"]


def guid(kind: str, index: int) -> str:
    return str(uuid.uuid5(NAMESPACE, f"{kind}:{index}"))


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def weighted_choice(values, weights):
    return RNG.choices(values, weights=weights, k=1)[0]


def make_fact(index: int, activity_day: date) -> dict:
    rep = REPS[(index + RNG.randrange(len(REPS))) % len(REPS)] if index < 96 else REPS[index % len(REPS)]
    account = ACCOUNTS[(index * 7 + RNG.randrange(len(ACCOUNTS))) % len(ACCOUNTS)]
    activity_type = weighted_choice(ACTIVITY_TYPES, ACTIVITY_WEIGHTS)
    action = weighted_choice(ACTIONS, ACTION_WEIGHTS)
    effective = weighted_choice(EFFECTIVE, EFFECTIVE_WEIGHTS)
    created_day = activity_day - timedelta(days=RNG.randint(2, 18))
    if created_day < date(2025, 1, 2):
        created_day = date(2025, 1, 2)
    created = datetime(created_day.year, created_day.month, created_day.day, RNG.randint(8, 17), RNG.randint(0, 59), RNG.randrange(60), tzinfo=timezone.utc)
    activity = datetime(activity_day.year, activity_day.month, activity_day.day, RNG.choice([9, 11, 14, 16]), RNG.randint(0, 59), 0, tzinfo=timezone.utc)
    fact_id = guid("fact", index)
    return {
        "FactRecordID": fact_id,
        "FactCreatedOn": iso(created),
        "FactCreatedBy": RNG.choice(["Matt Bleakley", "Jordan Lee", "Casey Morgan", "Avery Cole"]),
        "ActivityNaturalKey": f"ACT-{activity_day.year}-{index + 1:04d}",
        "AccountNumber": account,
        "AccountRep": rep,
        "RepFromNote": rep,
        "FactAction": action,
        "FactActionFromNoteTag": RNG.choice(["Quote", "Renewal", "Check-in", "Escalation", "Follow-up"]),
        "FactEffectiveAction": effective,
        "FactActivityDate": iso(activity),
        "ActivityType": activity_type,
        "IsEmailActivityRaw": "Yes" if activity_type == "Email" else "No",
        "EmailStatus": RNG.choice(["Sent", "Opened", "Replied"]) if activity_type == "Email" else "",
        "FactNoteText": "" if activity_type == "Email" else f"{action} note saved for {account} ({activity_type.lower()}).",
        "SourceRecordID": guid("source", index),
        "SourceTable": RNG.choice(["activitypointer", "email", "task", "phonecall"]),
        "SourceType": "Dataverse activity",
        "RecordStatus": "Complete" if effective == "Completed" else "Open",
    }


def build_audits(facts: list[dict], upcoming_ids: set[str]) -> tuple[list[dict], list[dict]]:
    audits: list[dict] = []
    changes: list[dict] = []
    audit_seq = 0
    change_seq = 0
    now = datetime(2026, 12, 16, 15, 0, 0, tzinfo=timezone.utc)

    for fact in facts:
        fid = fact["FactRecordID"]
        created = datetime.fromisoformat(fact["FactCreatedOn"].replace("Z", "+00:00"))
        activity = datetime.fromisoformat(fact["FactActivityDate"].replace("Z", "+00:00"))
        probability = 0.68 if fid in upcoming_ids else 0.84
        if RNG.random() > probability:
            continue
        event_count = RNG.randint(1, 4)
        end = min(now, activity + timedelta(days=RNG.randint(1, 8)))
        span_seconds = max(3600, int((end - created).total_seconds()))
        offsets = sorted(RNG.randint(0, span_seconds) for _ in range(event_count))
        previous_action = RNG.choice(ACTIONS)
        previous_effective = ""
        for offset in offsets:
            changed_at = created + timedelta(seconds=offset)
            if changed_at > now:
                changed_at = now - timedelta(minutes=RNG.randint(5, 600))
            audit_seq += 1
            audit_id = guid("audit", audit_seq)
            user = RNG.choice(AUDIT_USERS)
            audits.append({
                "auditid": audit_id,
                "FactRecordID": fid,
                "createdon": iso(changed_at),
                "action": 2,
                "operation": RNG.choice([1, 2]),
                "AuditUser": user,
            })
            field_count = 1 if RNG.random() < 0.62 else 2
            fields = RNG.sample(FIELD_NAMES, k=field_count)
            if "cr714_action" in fields or RNG.random() < 0.35:
                fields = list(dict.fromkeys(["cr714_action", *fields]))[:2]
            for field in fields:
                change_seq += 1
                if field == "cr714_action":
                    new_value = fact["FactAction"] if changed_at >= activity - timedelta(days=2) else RNG.choice(ACTIONS)
                    old_value = previous_action
                    previous_action = new_value
                elif field == "cr714_actionfromnotetag":
                    new_value = fact["FactActionFromNoteTag"]
                    old_value = RNG.choice(["", "Quote", "Renewal", "Follow-up"])
                else:
                    new_value = fact["FactEffectiveAction"] if changed_at >= activity else RNG.choice(["", "In Progress", "Pending"])
                    old_value = previous_effective
                    previous_effective = new_value
                changes.append({
                    "auditid": audit_id,
                    "FactRecordID": fid,
                    "createdon": iso(changed_at),
                    "AuditUser": user,
                    "Field": field,
                    "OldValue": old_value,
                    "NewValue": new_value,
                    "change_seq": change_seq,
                })

    # Orphan audit rows (audit exists, matching Fact row does not) to exercise reconciliation.
    for orphan in range(7):
        audit_seq += 1
        audit_id = guid("orphan-audit", orphan)
        changed_at = datetime(2026, 10, 1, 9, 0, 0, tzinfo=timezone.utc) + timedelta(days=orphan * 5, hours=orphan)
        fid = guid("missing-fact", orphan)
        user = RNG.choice(AUDIT_USERS)
        audits.append({
            "auditid": audit_id, "FactRecordID": fid, "createdon": iso(changed_at),
            "action": 2, "operation": 2, "AuditUser": user,
        })
        for field in ["cr714_action", "cr714_effectiveaction"][: 1 + (orphan % 2)]:
            change_seq += 1
            changes.append({
                "auditid": audit_id, "FactRecordID": fid, "createdon": iso(changed_at),
                "AuditUser": user, "Field": field,
                "OldValue": "Follow Up" if field == "cr714_action" else "",
                "NewValue": "Escalate Issue" if field == "cr714_action" else "Pending",
                "change_seq": change_seq,
            })
    return audits, changes


def main() -> None:
    facts: list[dict] = []
    # Historical actions: spread across 2025-01 to 2026-11.
    for i in range(110):
        start = date(2025, 1, 10)
        end = date(2026, 11, 25)
        day = start + timedelta(days=RNG.randint(0, (end - start).days))
        facts.append(make_fact(i, day))
    # Upcoming actions: Dec 2026, Jan 2027, Feb 2027.
    upcoming_days = [date(2026, 12, 18), date(2026, 12, 23), date(2027, 1, 8), date(2027, 1, 15),
                     date(2027, 1, 22), date(2027, 2, 3), date(2027, 2, 12), date(2027, 2, 24)]
    for i in range(110, 158):
        day = upcoming_days[i % len(upcoming_days)] + timedelta(days=(i % 3))
        if day >= WINDOW_END:
            day = WINDOW_END - timedelta(days=1)
        facts.append(make_fact(i, day))

    facts.sort(key=lambda row: row["FactCreatedOn"])
    upcoming = [dict(row, HorizonMonth=row["FactActivityDate"][:7]) for row in facts
                if WINDOW_START.isoformat() <= row["FactActivityDate"][:10] < WINDOW_END.isoformat()]
    upcoming_ids = {row["FactRecordID"] for row in upcoming}
    audits, changes = build_audits(facts, upcoming_ids)
    audits.sort(key=lambda row: row["createdon"])
    changes.sort(key=lambda row: (row["createdon"], row["change_seq"]))

    meta = {
        "generatedAt": datetime(2026, 12, 16, 15, 0, 0, tzinfo=timezone.utc).isoformat().replace("+00:00", "Z"),
        "label": "LOCAL TEST DATA - SYNTHETIC",
        "windowStart": WINDOW_START.isoformat(),
        "windowEnd": WINDOW_END.isoformat(),
        "sourceNote": "Synthetic records shaped like the ACT fact, audit and org tables. No real customer or employee data.",
    }

    def dump(name: str, payload) -> None:
        (DATA_DIR / name).write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    dump("facts.json", facts)
    dump("facts_3month.json", upcoming)
    dump("audits.json", audits)
    dump("audit_changes.json", [{k: v for k, v in row.items() if k != "change_seq"} for row in changes])
    dump("org.json", ORG)
    dump("test-data.json", {
        "meta": meta,
        "org": ORG,
        "facts": facts,
        "facts3Month": upcoming,
        "audits": audits,
        "auditChanges": [{k: v for k, v in row.items() if k != "change_seq"} for row in changes],
    })
    (DATA_DIR / "README.md").write_text(
        "# Local test data\n\n"
        "Synthetic data generated by `build/make_test_data.py` on 2026-12-16. It matches the\n"
        "columns used by the Action Tracker Power BI semantic model and the local shelf app.\n\n"
        f"- Facts: {len(facts)}\n- Upcoming 3 month facts: {len(upcoming)}\n"
        f"- Audit rows: {len(audits)}\n- Audit field changes: {len(changes)}\n\n"
        "No real Dataverse or customer data is included.\n", encoding="utf-8")
    print(json.dumps({"facts": len(facts), "upcoming": len(upcoming), "audits": len(audits), "changes": len(changes)}))


if __name__ == "__main__":
    main()
