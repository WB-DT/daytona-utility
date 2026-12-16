"""Build mock-data.json for ACT from the DT_Act_FCTBL export.

ACTPrerelease.html reads Dataverse entity sets, not a local file. This file is
shaped as drop-in OData response bodies: one key per entity set, each with a
`value` list that holds exactly the fields the build requests with `$select`.

Every person, company, email, phone, street and account number is fake.
"""

import hashlib
import json
import os
import re
import uuid
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

SRC = Path(
    ".cloud-attachments/"
    "ddd828081a97a5b2023fec127e5e9e6585a15962b38d5575378aa2bd438a604d.txt"
)
OUT = Path("mock-data.json")
REP = os.environ.get("MOCK_REP", "Test Rep")
TODAY = date.today()
MAX_ACCOUNTS = 41

# Fields the app asks for, copied from ACTPrerelease.html
# (build 6.10.26-act44-cache-hardening-1, exportVerifiedFields).
FIELDS = {
    "cr714_accountmanagementdatasets": [
        "cr714_accountmanagementdatasetid", "cr714_accountnum", "cr714_accountname",
        "cr714_action", "cr714_actionmessage", "cr714_address", "cr714_emaillatest",
        "cr714_emailmost", "cr714_followup", "cr714_managernotes", "cr714_namelatest",
        "cr714_namemost", "cr714_phone", "cr714_rep",
        "cr714_importantaccountinformation", "cr714_accountmanagementnotes",
        "cr714_actionemailsent",
    ],
    "cr714_cadencedatasets": [
        "cr714_cadencedatasetid", "cr714_accountnum", "cr714_action",
        "cr714_actionmessage", "cr714_billingaddress", "cr714_company",
        "cr714_emaillatest", "cr714_emailmost", "cr714_managernotes",
        "cr714_namelatest", "cr714_namemost", "cr714_primaryphone", "cr714_qbnotes",
        "cr714_retentionrep", "cr714_followup",
    ],
    "cr714_prospectingdatasets": [
        "cr714_prospectingdatasetid", "modifiedon", "statecode", "cr714_accountnum",
        "cr714_accountrep", "cr714_acctname", "cr714_action", "cr714_actionmessage",
        "cr714_email_latest", "cr714_emailsentstatus", "cr714_emailsenttimestamp",
        "cr714_importantaccountinfo", "cr714_managernotes", "cr714_namelatest",
        "cr714_phone", "cr714_prospectingnotes", "cr714_repassigned",
        "cr714_followup", "cr714_address", "cr714_intro",
    ],
    "cr714_leads_2s": [
        "cr714_leads_2id", "modifiedon", "statecode", "cr714_accountnum",
        "cr714_accountname", "cr714_address", "cr714_assignedrep",
        "cr714_emailmost", "cr714_leadnotes", "cr714_namemost", "cr714_phone",
        "cr714_quote", "cr714_largeopp", "cr714_convertedtoaccount",
        "cr714_action", "cr714_actionmessage", "cr714_followup",
    ],
    "cr714_louisebrowndatasets": [
        "cr714_louisebrowndatasetid", "cr714_accountname", "cr714_accountnum",
        "cr714_accountrep", "cr714_action", "cr714_actionemailsent",
        "cr714_actionmessage", "cr714_address", "cr714_assignedrep",
        "cr714_emaillatest", "cr714_emailmost", "cr714_namelatest",
        "cr714_namemost", "cr714_phone", "cr714_notesfr", "cr714_intro",
        "cr714_managernotes", "cr714_followup",
    ],
    "cr714_dt_act_fctbls": [
        "cr714_dt_act_fctblid", "cr714_activitydate", "cr714_notedate",
        "cr714_activitytype", "cr714_notetext", "cr714_notetextraw",
        "cr714_emailsubject", "cr714_emailbody", "cr714_sourcetype",
        "cr714_sourcetable", "cr714_repfromnote", "cr714_accountnumber",
    ],
    "cr714_employeeinformation1s": [
        "cr714_employeeinformation1id", "cr714_employeename",
        "cr714_managerassigned",
    ],
}

# Filter field per set, used by the app with the signed-in rep name.
REP_FIELD = {
    "cr714_accountmanagementdatasets": "cr714_rep",
    "cr714_cadencedatasets": "cr714_retentionrep",
    "cr714_prospectingdatasets": "cr714_repassigned",
    "cr714_louisebrowndatasets": "cr714_assignedrep",
    "cr714_leads_2s": "cr714_assignedrep",
}


def cells(line: str) -> list[str]:
    parts = re.split(r"(?<!\\)\|", line.strip())
    return [p.strip().replace("\\|", "|") for p in parts[1:-1]]


text = SRC.read_text(encoding="utf-8", errors="replace")
lines = [ln for ln in text.splitlines() if ln.startswith("|")]
if len(lines) < 3:
    raise SystemExit("no table found in the export")

header = cells(lines[0])
index = {name: i for i, name in enumerate(header)}
rows = []
for line in lines[1:]:
    if set(line.strip()) <= set("|-: "):
        continue
    values = cells(line)
    if len(values) < len(header):
        continue
    rows.append({name: values[i] for name, i in index.items()})


def col(row: dict, name: str) -> str:
    return (row.get(name) or "").strip()


def iso(value: str) -> str:
    try:
        return parsedate_to_datetime(value).date().isoformat()
    except (TypeError, ValueError):
        return ""


by_account: dict[str, dict] = {}
for row in rows:
    number = col(row, "cr714_accountnumber")
    if not number:
        continue
    old = by_account.get(number)
    if old is None or len(col(row, "cr714_notetext")) > len(col(old, "cr714_notetext")):
        by_account[number] = row

buckets: dict[tuple[str, str], list[dict]] = {}
for row in by_account.values():
    key = (col(row, "cr714_sourcetable"), col(row, "cr714_action"))
    buckets.setdefault(key, []).append(row)

chosen: list[dict] = []
while len(chosen) < MAX_ACCOUNTS and any(buckets.values()):
    for key in sorted(buckets):
        if buckets[key] and len(chosen) < MAX_ACCOUNTS:
            chosen.append(buckets[key].pop(0))

FIRST = [
    "Avery", "Blake", "Casey", "Dana", "Ellis", "Frankie", "Greer", "Harper",
    "Indigo", "Jules", "Kendall", "Logan", "Marlow", "Noor", "Oakley", "Parker",
    "Quinn", "Reese", "Sage", "Tatum", "Uma", "Vale", "Wren", "Yuki",
]
LAST = [
    "Abbott", "Brennan", "Calloway", "Doyle", "Ellison", "Foster", "Grant",
    "Hollis", "Iverson", "Jarvis", "Keene", "Lowell", "Mercer", "Nolan",
    "Osgood", "Pruitt", "Quill", "Rowan", "Sutton", "Thorne", "Underwood",
    "Vance", "Whitlock", "Yates",
]
COMPANY_A = [
    "Blue", "Cedar", "Granite", "Harbor", "Juniper", "Keystone", "Lakeside",
    "Meridian", "North", "Orchard", "Pine", "River", "Summit", "Union",
]
COMPANY_B = [
    "Dental", "Legal", "Medical", "Print", "Property", "Design", "Logistics",
    "Financial", "Church", "Clinic", "Partners", "Associates",
]
COMPANY_C = ["LLC", "Inc", "Group", "PC", "Co"]
STREETS = [
    "Maple Street", "Oak Avenue", "Union Square", "Prospect Hill Road",
    "Commerce Way", "Elm Street", "Beacon Street", "Foundry Lane",
    "Willow Court", "Market Street", "Highland Avenue", "Mills Road",
]
PLACES = [
    ("Springfield", "MA", "01103"),
    ("Worcester", "MA", "01608"),
    ("Hartford", "CT", "06103"),
    ("Stamford", "CT", "06901"),
    ("Albany", "NY", "12207"),
    ("Syracuse", "NY", "13202"),
    ("Providence", "RI", "02903"),
    ("Portland", "ME", "04101"),
    ("Manchester", "NH", "03101"),
    ("Burlington", "VT", "05401"),
]
ROLES = ["Office Manager", "Buyer", "Controller", "Operations Lead", "Owner"]
TIERS = ["A", "B", "C"]

NOTES = [
    "Called the office. Left a message with the front desk.",
    "Spoke to the buyer about paper and toner pricing.",
    "They asked for a quote on twelve cases. Sent the list.",
    "No answer. Tried again after lunch.",
    "The manager is out until Monday. Call back then.",
    "They will review the contract and reply next week.",
    "Front desk asked us to email the order guide.",
    "Order placed for the usual mix. Confirmed the ship date.",
    "Long note: the customer listed every item they buy, the size of each pack, "
    "the price they pay now, the delivery day for each branch, and the name of the "
    "person who signs for each delivery. They want one quote for all of it.",
    "Called about the invoice. They will pay it on Friday.",
]

BLOCK = set()
for row in by_account.values():
    for field in (
        "cr714_companyname",
        "cr714_d365accountname",
        "cr714_contactname",
        "cr714_accountrep",
    ):
        for word in re.findall(r"[A-Za-z]{3,}", col(row, field)):
            BLOCK.add(word.lower())
for word in ("the", "and", "llc", "inc", "group", "bank", "care", "home"):
    BLOCK.discard(word)


def pick(items: list, key: str):
    digest = hashlib.sha1(key.encode("utf-8")).hexdigest()
    return items[int(digest, 16) % len(items)]


def fake_person(key: str) -> str:
    return f"{pick(FIRST, 'first:' + key)} {pick(LAST, 'last:' + key)}"


def fake_company(key: str) -> str:
    return (
        f"{pick(COMPANY_A, 'a:' + key)} {pick(COMPANY_B, 'b:' + key)}"
        f" {pick(COMPANY_C, 'c:' + key)}"
    )


def fake_email(key: str) -> str:
    return fake_person(key).lower().replace(" ", ".") + "@example.com"


def fake_phone(key: str) -> str:
    digest = hashlib.sha1(("phone:" + key).encode("utf-8")).hexdigest()
    digits = "".join(ch for ch in digest if ch.isdigit()).ljust(7, "0")
    return f"(555) {digits[:3]}-{digits[3:7]}"


def fake_address(key: str) -> tuple[str, str, str, str]:
    digest = hashlib.sha1(("addr:" + key).encode("utf-8")).hexdigest()
    number = 10 + int(digest[:2], 16) % 980
    city, state, zip_code = pick(PLACES, "place:" + key)
    return f"{number} {pick(STREETS, 'street:' + key)}", city, state, zip_code


def guid(entity: str, key: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"act-mock:{entity}:{key}"))


def clean_note(note: str, key: str) -> str:
    if not note:
        return ""
    for word in re.findall(r"[A-Za-z]{3,}", note):
        if word.lower() in BLOCK:
            return pick(NOTES, "note:" + key)
    if re.search(r"@|https?://|\(\d{3}\)|\bC\d{7}\b|\b\d{3}[-.]\d{3}[-.]\d{4}\b", note):
        return pick(NOTES, "note:" + key)
    return re.sub(r"\s+", " ", note)[:400]


def day(offset: int) -> str:
    return (TODAY - timedelta(days=offset)).isoformat()


def stamp(offset: int, hour: int = 14) -> str:
    return f"{day(offset)}T{hour:02d}:05:00Z"


# Each account goes to one list, so the five lists fill up.
SPLIT = [
    ("cr714_accountmanagementdatasets", 14),
    ("cr714_cadencedatasets", 12),
    ("cr714_prospectingdatasets", 8),
    ("cr714_louisebrowndatasets", 4),
    ("cr714_leads_2s", 3),
]

records: dict[str, list[dict]] = {name: [] for name in FIELDS}
accounts = []

cursor = 0
for entity, count in SPLIT:
    for row in chosen[cursor:cursor + count]:
        cursor += 1
        real_number = col(row, "cr714_accountnumber")
        key = real_number
        number = f"C{9100000 + len(accounts) + 1}"
        company = fake_company(key)
        contact = fake_person("contact:" + key)
        email = fake_email("contact:" + key)
        phone = fake_phone("contact:" + key)
        street, city, state, zip_code = fake_address(key)
        address = f"{street}, {city}, {state} {zip_code}"
        note_text = clean_note(col(row, "cr714_notetext"), key)
        note = ""
        if note_text:
            # ACT parses notes by these two headers. A plain string is ignored.
            note_date = (TODAY - timedelta(days=20 + len(accounts) % 15)).strftime("%m/%d/%Y")
            note = (
                f"Modified On: {note_date} 08:15 AM\n"
                f"Modified By: {fake_person('author:' + key)}\n"
                f"Note: {note_text}"
            )
        action = col(row, "cr714_action") or "No Action"
        message = col(row, "cr714_actionmessage")[:300]
        followup = day(14) if action not in ("No Action", "") else ""
        important = len(accounts) % 7 == 0
        manager_note = "Watch the renewal date." if len(accounts) % 5 == 0 else ""
        accounts.append((number, company, contact, email, phone))

        if len(accounts) % 9 == 0:
            note = ""  # a few empty notes, so the No Notes filter has rows

        base = {
            "cr714_accountnum": number,
            "cr714_action": action,
            "cr714_actionmessage": f"Mock action for {company}.",
            "cr714_managernotes": manager_note,
            "cr714_followup": followup,
            "statecode": 0,
            "modifiedon": stamp(len(accounts) % 30),
        }

        if entity == "cr714_accountmanagementdatasets":
            base.update({
                "cr714_accountmanagementdatasetid": guid(entity, key),
                "cr714_accountname": company,
                "cr714_acctname": company,
                "cr714_address": address,
                "cr714_emaillatest": email,
                "cr714_emailmost": email,
                "cr714_namelatest": contact,
                "cr714_namemost": contact,
                "cr714_phone": phone,
                "cr714_rep": REP,
                "cr714_importantaccountinformation": important,
                "cr714_accountmanagementnotes": note,
                "cr714_actionemailsent": stamp(20) if action == "Cadence" else None,
            })
        elif entity == "cr714_cadencedatasets":
            base.update({
                "cr714_cadencedatasetid": guid(entity, key),
                "cr714_billingaddress": address,
                "cr714_company": company,
                "cr714_emaillatest": email,
                "cr714_emailmost": email,
                "cr714_namelatest": contact,
                "cr714_namemost": contact,
                "cr714_primaryphone": phone,
                "cr714_qbnotes": note,
                "cr714_retentionrep": REP,
            })
        elif entity == "cr714_prospectingdatasets":
            base.update({
                "cr714_prospectingdatasetid": guid(entity, key),
                "cr714_accountrep": REP,
                "cr714_acctname": company,
                "cr714_email_latest": email,
                "cr714_emailsentstatus": "Sent" if action == "Cadence" else "",
                "cr714_emailsenttimestamp": stamp(20) if action == "Cadence" else None,
                "cr714_importantaccountinfo": important,
                "cr714_namelatest": contact,
                "cr714_phone": phone,
                "cr714_prospectingnotes": note,
                "cr714_repassigned": REP,
                "cr714_address": address,
                "cr714_intro": True,
            })
        elif entity == "cr714_louisebrowndatasets":
            base.update({
                "cr714_louisebrowndatasetid": guid(entity, key),
                "cr714_accountname": company,
                "cr714_accountrep": REP,
                "cr714_actionemailsent": stamp(20) if action == "Cadence" else None,
                "cr714_address": address,
                "cr714_assignedrep": REP,
                "cr714_emaillatest": email,
                "cr714_emailmost": email,
                "cr714_namelatest": contact,
                "cr714_namemost": contact,
                "cr714_phone": phone,
                "cr714_notesfr": note,
                "cr714_intro": True,
            })
        else:  # leads
            base.update({
                "cr714_leads_2id": guid(entity, key),
                "cr714_accountname": company,
                "cr714_address": address,
                "cr714_assignedrep": REP,
                "cr714_emailmost": email,
                "cr714_leadnotes": note,
                "cr714_namemost": contact,
                "cr714_phone": phone,
                "cr714_quote": len(accounts) % 4 == 0,
                "cr714_largeopp": len(accounts) % 6 == 0,
                "cr714_convertedtoaccount": False,
            })

        record = {field: base.get(field) for field in FIELDS[entity]}
        if entity in REP_FIELD:
            record["statecode"] = 0  # the app filters every dataset on statecode eq 0
        records[entity].append(record)

# Timeline rows: two per account, inside the app's six-month window.
for index, (number, company, contact, _email, _phone) in enumerate(accounts):
    for step, (kind, note) in enumerate(
        [("Save", "Called the office and left a note."), ("General Note", "Account reviewed.")]
    ):
        records["cr714_dt_act_fctbls"].append({
            "cr714_dt_act_fctblid": guid("fact", f"{number}:{step}"),
            "cr714_activitydate": day(3 + index % 40 + step),
            "cr714_notedate": day(3 + index % 40 + step),
            "cr714_activitytype": kind,
            "cr714_notetext": note,
            "cr714_notetextraw": note,
            "cr714_emailsubject": "",
            "cr714_emailbody": "",
            "cr714_sourcetype": "ACT Fact Table",
            "cr714_sourcetable": "cr714_dt_act_fctbls",
            "cr714_repfromnote": fake_person("rep:" + number),
            "cr714_accountnumber": number,
        })

records["cr714_employeeinformation1s"] = [
    {
        "cr714_employeeinformation1id": guid("employee", REP),
        "cr714_employeename": REP,
        "cr714_managerassigned": "Harper Drift",
    },
    {
        "cr714_employeeinformation1id": guid("employee", "Quest Arbor"),
        "cr714_employeename": "Quest Arbor",
        "cr714_managerassigned": "Quest Arbor",
    },
]

payload = {
    "meta": {
        "app": "ACTPrerelease.html",
        "source": "DT_Act_FCTBL.xlsx (trimmed)",
        "built": TODAY.isoformat(),
        "rep": REP,
        "shape": "Dataverse Web API response body per entity set: {value: [...]}",
        "fieldsSource": "exportVerifiedFields and the fact-table $select in ACTPrerelease.html",
        "filters": REP_FIELD,
        "counts": {name: len(rows_) for name, rows_ in records.items()},
        "note": (
            "All names, companies, emails, phones, streets and account numbers are fake. "
            "Each list only shows records whose rep field equals the signed-in rep, "
            "so set MOCK_REP to that name before you build the file."
        ),
    },
    **{name: {"value": rows_} for name, rows_ in records.items()},
}

OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
Path("tools/act-fields.json").write_text(
    json.dumps({"fields": FIELDS, "repField": REP_FIELD}, indent=2) + "\n",
    encoding="utf-8",
)
print("rep:", REP)
print("counts:", {name: len(rows_) for name, rows_ in records.items()})
print("wrote", OUT)
