"""Build the fake Dataverse fixtures for the BevLytiq Sales Hub tests.

Run:  python bevlytiq-sales-hub/tools/make_fixture.py
Writes bevlytiq-sales-hub/mock-data.json (deal mode) and mock-data-logmode.json (log mode).
All people, accounts and numbers are fake. No real customer data is used.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORG = "org23279050.crm.dynamics.com"
TODAY = "2026-12-18"

STAGES = [("Lead", 100000000), ("Quoting", 100000001), ("Pending Approval", 100000002), ("Sent for E-Sign", 100000003), ("Closed-Won", 100000004), ("Closed-Lost", 100000005)]
MODES = [("Rental", 100000000), ("Demo", 100000001), ("Lease-Purchase", 100000002), ("Sale", 100000003)]
TYPES = [("New", 100000000), ("Enhancement", 100000001), ("Win-Back", 100000002)]
CAT = {
    "KEUK1500S": ("Keurig K1500", 15, 12.75, 75, 0),
    "TPLBPO1SHS": ("Oasis Atlantis Cooler", 12, 10, 50, 0),
    "TPL506544C": ("Aquarius Bottom Load", 18, 15, 75, 0),
    "KEUK2500S": ("Keurig K2500", 35, 31.5, 150, 79.99),
    "KEUK3500S": ("Keurig K3500", 45, 40.5, 200, 79.99),
    "KEUK4500S": ("Keurig K4500S", 55, 49.5, 250, 79.99),
    "TPLPOU1ACTHSK": ("Oasis Aquarius POU", 40, 36, 0, 79.99),
    "NESMOM100": ("Nespresso Momento 100", 125, 125, 350, 79.99),
    "VKI202212005": ("Eccellenza Touch", 175, 175, 450, 79.99),
}
CODE = {label: n for label, n in STAGES}
MCODE = {label: n for label, n in MODES}
TCODE = {label: n for label, n in TYPES}


def eq(sku, qty, price=None, install=None, subsidized=False):
    name, lst, floor, minspend, inst = CAT[sku]
    return {"id": "E-" + sku, "qty": qty, "sku": sku, "desc": name, "price": lst if price is None else price, "subsidized": subsidized, "install": inst if install is None else install}


def pr(desc, unit, minm):
    return {"id": "P-" + str(sum(ord(c) * (i + 1) for i, c in enumerate(desc)) % 100000), "desc": desc, "unitPrice": unit, "minMonthly": minm}


def h(at, text, kind="system", by=""):
    return {"at": at, "text": text, "kind": kind, "by": by}


def t(tid, opp_id, kind, title, due, done=False):
    return {"id": tid, "oppId": opp_id, "kind": kind, "title": title, "due": due, "done": done, "created": "2026-12-08T09:00"}


def team(rep="Jordan Reyes"):
    return {"repName": rep, "repPhone": "508-555-0142", "branchManager": "Dana Whitfield", "accountExec": "Marcus Bell", "ocsSpecialist": "Priya Nair", "salesRep": rep, "csr": "Alyssa Moreno"}


def make_f(rep="Jordan Reyes", **kw):
    f = {"email": "", "startDate": "2026-12-22"}
    f.update(team(rep))
    f.update(kw)
    return f


def opp(oid, typ, mode, term, stage, f, equipment, pricing, history, tasks, stageAt, **extra):
    o = {"id": oid, "type": typ, "parentId": None, "mode": mode, "termMonths": term, "stage": stage, "owner": f.get("repName", "Jordan Reyes"),
         "created": history[0]["at"], "updated": history[-1]["at"], "stageAt": stageAt, "f": f, "equipment": equipment, "pricing": pricing,
         "history": history, "notes": "", "signer": None, "approval": None, "lost": None, "tasks": tasks}
    o.update(extra)
    return o


def payload(o):
    p = dict(o)
    return json.dumps(p, separators=(",", ":"))


def optset(logical, pairs):
    return {"LogicalName": logical, "AttributeType": "Picklist", "IsValidForCreate": True, "IsValidForUpdate": True,
            "OptionSet": {"Options": [{"Value": n, "Label": {"UserLocalizedLabel": {"Label": lab}}} for lab, n in pairs]}}


def strattr(logical, maxlen=200, create=True, update=True, secured=False):
    a = {"LogicalName": logical, "AttributeType": "String", "IsValidForCreate": create, "IsValidForUpdate": update, "MaxLength": maxlen}
    if secured:
        a["IsSecured"] = True
    return a


def memo(logical, maxlen=100000):
    return {"LogicalName": logical, "AttributeType": "Memo", "IsValidForCreate": True, "IsValidForUpdate": True, "MaxLength": maxlen}


def readonly(logical, typ="DateTime"):
    return {"LogicalName": logical, "AttributeType": typ, "IsValidForCreate": False, "IsValidForUpdate": False}


def log_attributes(with_payload=True):
    a = [readonly("cr714_beveragelogid", "Uniqueidentifier"), strattr("cr714_name"), strattr("cr714_accountname"), strattr("cr714_accountnumber", 40),
         strattr("cr714_contactname", 120), strattr("cr714_tele", 40), strattr("cr714_email", 100), strattr("cr714_repname", 80),
         optset("cr714_stage", STAGES), optset("cr714_mode", MODES), optset("cr714_type", TYPES),
         {"LogicalName": "cr714_termmonths", "AttributeType": "Integer", "IsValidForCreate": True, "IsValidForUpdate": True},
         strattr("cr714_equipment", 1000), memo("cr714_notes"), readonly("createdon"), readonly("modifiedon"),
         readonly("statecode", "State"), readonly("statuscode", "Status"),
         strattr("cr714_secret_note", 100, secured=True), strattr("cr714_locked", 100, update=False)]
    if with_payload:
        a.append(memo("cr714_payload", 1000000))
    return a


def solo_attributes():
    return [{"LogicalName": "cr714_syncid", "AttributeType": "Uniqueidentifier", "IsValidForCreate": False, "IsValidForUpdate": False},
            strattr("cr714_name", 200), strattr("cr714_note", 1000), strattr("cr714_status", 40), readonly("createdon")]


def log_row(entity_id, o, payload_on=True):
    f = o["f"]
    row = {
        "cr714_beveragelogid": entity_id,
        "cr714_name": o["id"],
        "cr714_accountname": f.get("accountName", ""),
        "cr714_accountnumber": f.get("accountNumber", ""),
        "cr714_contactname": f.get("contactName", ""),
        "cr714_tele": f.get("tele", ""),
        "cr714_email": f.get("email", ""),
        "cr714_repname": f.get("repName", o.get("owner", "")),
        "cr714_stage": CODE.get(o["stage"], 100000000),
        "cr714_stage@OData.Community.Display.V1.FormattedValue": o["stage"],
        "cr714_mode": MCODE.get(o["mode"], 100000000),
        "cr714_mode@OData.Community.Display.V1.FormattedValue": o["mode"],
        "cr714_type": TCODE.get(o.get("type", "New"), 100000000),
        "cr714_type@OData.Community.Display.V1.FormattedValue": o.get("type", "New"),
        "cr714_termmonths": o.get("termMonths", 12),
        "cr714_equipment": "; ".join((e.get("desc") or e["sku"]) + " x" + str(e["qty"]) for e in o.get("equipment", [])),
        "cr714_notes": o.get("notes", ""),
        "createdon": o.get("created", "2026-12-08T09:00:00Z"),
        "modifiedon": o.get("updated", "2026-12-10T09:00:00Z"),
        "statecode": 0, "statuscode": 1,
        "cr714_secret_note": "never send this",
    }
    if payload_on:
        row["cr714_payload"] = payload(o)
    return row


def build_deals():
    jordan = make_f("Jordan Reyes", accountNumber="C2040104", accountName="Pinpoint Global Communications", billingAddress="200 Riverfront Plaza, Suite 110", shippingAddress="200 Riverfront Plaza, Suite 110", city="Nashua", state="NH", zip="03060", employees="45", contactName="Renee Calloway", floor="1", room="110", tele="603-555-0187", ext="204", hours="M-F 9:00 AM - 3:00 PM", email="renee.calloway@example.com")
    o1 = opp("OPP-26-1001", "New", "Rental", 12, "Quoting", jordan, [eq("KEUK3500S", 2, 45.0)], [pr("Keurig K-Cup variety (96 ct)", 61.25, 250)],
             [h("2026-12-08T09:00", "Opportunity created"), h("2026-12-10T11:00", "Sent quote to Renee Calloway", "Email", "Jordan Reyes")],
             [t("T-101", "OPP-26-1001", "Call", "Confirm cooler placement with Renee", "2026-12-18"), t("T-102", "OPP-26-1001", "Email", "Send revised quote", "2026-12-21")], "2026-12-08T09:00")
    o2 = opp("OPP-26-1002", "New", "Rental", 24, "Pending Approval", make_f("Jordan Reyes", accountNumber="C3318820", accountName="NYC Health + Hospitals", billingAddress="125 Worth Street, Accounts Payable", shippingAddress="462 First Avenue, Staff Lounge Bldg A", city="New York", state="NY", zip="10016", employees="620", contactName="Marisol Ventura", floor="3", room="3E-112", tele="212-555-0133", ext="3301", hours="Mon-Sun 24 hrs; receiving M-F 7:00 AM - 3:00 PM", email="marisol.ventura@example.com"),
             [eq("VKI202212005", 2, 175.0), eq("KEUK3500S", 3, 39.0)], [pr("Eccellenza whole bean house blend (case)", 86.5, 900), pr("Keurig K-Cup variety (96 ct)", 61.25, 600)],
             [h("2026-12-07T10:00", "Opportunity created"), h("2026-12-09T10:00", "Submitted and routed to manager approval (Tier 3 Specialty)")],
             [t("T-103", "OPP-26-1002", "Follow-up", "Check approval with Dana", "2026-12-19")], "2026-12-09T10:00")
    o3 = opp("OPP-26-1003", "New", "Rental", 12, "Sent for E-Sign", make_f("Jordan Reyes", accountNumber="C2675510", accountName="Harborview Dental Partners", billingAddress="77 Commercial Wharf, Suite 2", shippingAddress="77 Commercial Wharf, Suite 2", city="Boston", state="MA", zip="02110", employees="28", contactName="Gwen Okafor", floor="2", room="Staff Kitchen", tele="617-555-0164", ext="12", hours="M-Th 7:30 AM - 5:00 PM, F 7:30 AM - 1:00 PM", email="gwen.okafor@example.com"),
             [eq("KEUK2500S", 1, 35.0)], [pr("Dunkin' Original K-Cups (88 ct)", 64.99, 200)],
             [h("2026-12-04T10:00", "Opportunity created"), h("2026-12-06T10:00", "Submitted within guardrails. BSA sent for e-sign")],
             [t("T-104", "OPP-26-1003", "Call", "Call Gwen Okafor to get the BSA signed", "2026-12-18")], "2026-12-06T10:00")
    o4 = opp("OPP-26-1004", "New", "Rental", 12, "Closed-Lost", make_f("Jordan Reyes", accountNumber="C1987745", accountName="Northcoast Asset Management", billingAddress="1 Harbor Point Drive, 9th Floor", shippingAddress="1 Harbor Point Drive, 9th Floor", city="Stamford", state="CT", zip="06902", employees="85", contactName="Trevor Lindqvist", floor="9", room="Pantry", tele="203-555-0119", ext="", hours="M-F 8:00 AM - 6:00 PM", email="trevor.lindqvist@example.com"),
             [eq("KEUK4500S", 2, 55.0), eq("TPLPOU1ACTHSK", 1, 40.0)], [pr("Green Mountain K-Cups (assorted)", 58.99, 500)],
             [h("2026-10-31T10:00", "Opportunity created"), h("2026-11-19T10:00", "Closed-Lost: Competitor (Aramark Refreshment)")], [], "2026-11-19T10:00",
             lost={"reason": "Competitor", "competitor": "Aramark Refreshment", "at": "2026-11-19T10:00", "note": "Bundled pantry program with snacks."})
    o5 = opp("OPP-26-1005", "New", "Lease-Purchase", 24, "Closed-Won", make_f("Jordan Reyes", accountNumber="C2899012", accountName="Meridian Architecture Studio", billingAddress="31 Exchange Place", shippingAddress="31 Exchange Place, 4th Floor", city="Providence", state="RI", zip="02903", employees="38", contactName="Sasha Petrov", floor="4", room="Cafe", tele="401-555-0150", ext="", hours="M-F 8:00 AM - 6:00 PM", email="sasha.petrov@example.com"),
             [eq("NESMOM100", 1, 125.0), eq("TPL506544C", 1, 18.0)], [pr("Nespresso Momento capsules (assorted)", 1.05, 400)],
             [h("2026-10-16T10:00", "Opportunity created"), h("2026-10-21T10:00", "Manager approved (Tier 3)"), h("2026-10-23T10:00", "BSA signed by Sasha Petrov. Closed-Won")], [], "2026-10-23T10:00",
             signer={"name": "Sasha Petrov", "title": "Studio Operations Lead"}, approval={"by": "Dana Whitfield (Manager)", "at": "2026-10-21T10:00", "decision": "Approved", "note": ""}, executedAt="2026-10-23T10:00")
    o6 = opp("OPP-26-1006", "New", "Rental", 12, "Lead", make_f("Jordan Reyes", accountNumber="C3550109", accountName="Summit Ridge Engineering", billingAddress="18 Technology Drive", shippingAddress="18 Technology Drive", city="Bedford", state="NH", zip="03110", employees="95", contactName="Omar Feld", floor="", room="", tele="", ext="", hours="M-F 7:30 AM - 4:30 PM", email="omar.feld@example.com"),
             [], [], [h("2026-12-10T07:49", "Lead created from site survey notes")], [t("T-106", "OPP-26-1006", "Call", "Discovery call with Omar Feld", "2026-12-22")], "2026-12-10T07:49",
             notes="Two breakrooms, sink line under counter in Breakroom A. Headcount 95. Currently on a Primo bottled-water route.")
    row7 = {"cr714_beveragelogid": "b1000000-0000-4000-8000-000000000007", "cr714_name": "OPP-26-1007", "cr714_accountname": "Ridgeline Logistics", "cr714_accountnumber": "C3402291",
            "cr714_contactname": "Luis Batista", "cr714_tele": "508-555-0170", "cr714_email": "luis.batista@example.com", "cr714_repname": "Jordan Reyes",
            "cr714_stage": 100000001, "cr714_stage@OData.Community.Display.V1.FormattedValue": "Quoting", "cr714_mode": 100000000, "cr714_mode@OData.Community.Display.V1.FormattedValue": "Rental",
            "cr714_type": 100000000, "cr714_type@OData.Community.Display.V1.FormattedValue": "New", "cr714_termmonths": 12,
            "cr714_equipment": "Keurig K3500S x2; Oasis Atlantis Cooler x1", "cr714_notes": "Driver lounge and dock office.", "cr714_payload": "",
            "createdon": "2026-12-05T09:00:00Z", "modifiedon": "2026-12-09T09:00:00Z", "statecode": 0, "statuscode": 1}

    c1 = opp("OPP-26-2001", "New", "Rental", 24, "Quoting", make_f("Casey Nolan", accountNumber="C3477120", accountName="Bayside Pediatric Group", billingAddress="900 Ocean Avenue", shippingAddress="900 Ocean Avenue, Suite 300", city="Portsmouth", state="NH", zip="03801", employees="60", contactName="Dr. Kendra Hale", tele="603-555-0191", hours="M-F 7:00 AM - 7:00 PM", email="kendra.hale@example.com", accountExec="Sofia Grant"),
             [eq("KEUK4500S", 2, 55.0)], [pr("Keurig K-Cup variety (96 ct)", 61.25, 300)],
             [h("2026-12-06T10:00", "Opportunity created")], [t("T-201", "OPP-26-2001", "Call", "Call Dr. Hale office manager", "2026-12-19")], "2026-12-06T10:00")
    c2 = opp("OPP-26-2002", "New", "Rental", 12, "Lead", make_f("Casey Nolan", accountNumber="C3510034", accountName="Granite State Credit Union", billingAddress="410 Elm Street", shippingAddress="410 Elm Street, Branch Breakroom", city="Manchester", state="NH", zip="03101", employees="22", contactName="Holly Brandt", tele="603-555-0128", hours="M-F 8:30 AM - 5:00 PM", email="holly.brandt@example.com"),
             [], [], [h("2026-12-09T10:00", "Opportunity created")], [t("T-202", "OPP-26-2002", "Email", "Send intro email to Holly", "2026-12-20")], "2026-12-09T10:00")

    rows = [log_row("b1000000-0000-4000-8000-00000000000%d" % i, o) for i, o in enumerate([o1, o2, o3, o4, o5, o6], start=1)]
    rows.append(row7)
    rows.append(log_row("b1000000-0000-4000-8000-000000000008", c1))
    rows.append(log_row("b1000000-0000-4000-8000-000000000009", c2))
    return rows


def build_employees():
    def e(n, email, name, repname, title, dept, mgr, sup="", srm="", flags=None):
        fl = flags or {}
        return {"cr714_employeeinformation1id": "e1000000-0000-4000-8000-00000000000%d" % n, "cr714_employeename": name, "cr714_repname": repname,
                "cr714_emailaddress": email, "cr714_title": title, "cr714_department": dept, "cr714_managerassigned": mgr, "cr714_supervisors": sup,
                "cr714_srmanager": srm, "cr714_managerflag": fl.get("manager", False), "cr714_srmanagerflag": fl.get("srManager", False),
                "cr714_supervisorflag": fl.get("supervisor", False), "cr714_directorflag": fl.get("director", False), "cr714_goldstarflag": fl.get("goldstar", False),
                "cr714_status": "Active", "statecode": 0}
    return [
        e(1, "jordan.reyes@example.com", "Jordan Reyes", "Jordan Reyes", "Inside Sales Representative", "Beverage Service", "Dana Whitfield"),
        e(2, "dana.whitfield@example.com", "Dana Whitfield", "Dana Whitfield", "Sales Manager", "Beverage Service", "", flags={"manager": True}),
        e(3, "casey.nolan@example.com", "Casey Nolan", "Casey Nolan", "Inside Sales Representative", "Beverage Service", "Dana Whitfield"),
        e(4, "marcus.bell@example.com", "Marcus Bell", "Marcus Bell", "Account Executive", "Beverage Service", "Dana Whitfield"),
        e(5, "priya.nair@example.com", "Priya Nair", "Priya Nair", "OCS Specialist", "Beverage Service", "Dana Whitfield"),
    ]


def build_sync():
    return [
        {"cr714_employeetable_crm_syncid": "51000000-0000-4000-8000-000000000001", "cr714_repname": "Jordan Reyes", "cr714_managerassigned": "Dana Whitfield", "cr714_emailaddress": "jordan.reyes@example.com", "cr714_status": "Synced"},
        {"cr714_employeetable_crm_syncid": "51000000-0000-4000-8000-000000000002", "cr714_repname": "Casey Nolan", "cr714_managerassigned": "Dana Whitfield", "cr714_emailaddress": "casey.nolan@example.com", "cr714_status": "Synced"},
        {"cr714_employeetable_crm_syncid": "51000000-0000-4000-8000-000000000003", "cr714_repname": "Dana Whitfield", "cr714_managerassigned": "", "cr714_emailaddress": "dana.whitfield@example.com", "cr714_status": "Synced"},
    ]


def emp_attributes():
    return [readonly("cr714_employeeinformation1id", "Uniqueidentifier")] + [strattr(x) for x in ["cr714_employeename", "cr714_repname", "cr714_emailaddress", "cr714_title", "cr714_department", "cr714_managerassigned", "cr714_supervisors", "cr714_srmanager", "cr714_status"]] + \
        [{"LogicalName": x, "AttributeType": "Boolean", "IsValidForCreate": True, "IsValidForUpdate": True} for x in ["cr714_managerflag", "cr714_srmanagerflag", "cr714_supervisorflag", "cr714_directorflag", "cr714_goldstarflag"]] + [readonly("statecode", "State")]


def sync_attributes():
    return [readonly("cr714_employeetable_crm_syncid", "Uniqueidentifier")] + [strattr(x) for x in ["cr714_repname", "cr714_managerassigned", "cr714_emailaddress", "cr714_status"]]


def write(name, data):
    path = os.path.join(ROOT, name)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(name, os.path.getsize(path), "bytes")


def main():
    log_rows = build_deals()
    deals = {
        "meta": {"app": "BevLytiq Sales Hub", "org": ORG, "built": TODAY, "note": "All people, accounts and numbers are fake.", "logRows": len(log_rows)},
        "tables": {
            "cr714_beveragelog": {"entitySet": "cr714_beveragelogs", "logical": "cr714_beveragelog", "idAttr": "cr714_beveragelogid", "nameAttr": "cr714_name", "attributes": log_attributes(True), "rows": log_rows},
            "cr714_employeeinformation1": {"entitySet": "cr714_employeeinformation1s", "logical": "cr714_employeeinformation1", "idAttr": "cr714_employeeinformation1id", "nameAttr": "cr714_employeename", "attributes": emp_attributes(), "rows": build_employees()},
            "cr714_employeetable_crm_sync": {"entitySet": "cr714_employeetable_crm_syncs", "logical": "cr714_employeetable_crm_sync", "idAttr": "cr714_employeetable_crm_syncid", "nameAttr": "cr714_repname", "attributes": sync_attributes(), "rows": build_sync()},
        },
    }
    write("mock-data.json", deals)

    def lrow(eid, acct, rep, typ, note, at, follow="", status="Open", contact="", stage="Quoting", mode="Rental", isnum=None):
        r = {"cr714_beveragelogid": eid, "cr714_name": "LOG-" + eid[-3:], "cr714_accountname": acct, "cr714_repname": rep, "cr714_contactname": contact,
             "cr714_activitytype": typ, "cr714_notetext": note, "cr714_activitydate": at, "cr714_followupdate": follow, "cr714_status": status,
             "cr714_stage": CODE.get(stage, 100000001), "cr714_stage@OData.Community.Display.V1.FormattedValue": stage,
             "cr714_mode": MCODE.get(mode, 100000000), "cr714_mode@OData.Community.Display.V1.FormattedValue": mode,
             "cr714_type": 100000000, "cr714_type@OData.Community.Display.V1.FormattedValue": "New", "cr714_equipment": "Keurig K3500S x1",
             "cr714_tele": "603-555-0100", "cr714_email": "site.contact@example.com", "createdon": at + ":00Z", "modifiedon": at + ":00Z", "statecode": 0, "statuscode": 1}
        return r

    lrows = [
        lrow("c1000000-0000-4000-8000-000000000001", "Acme Spring Water Co", "Jordan Reyes", "Call", "Spoke with Renee about K3500 pricing", "2026-12-10T09:00", contact="Renee Calloway"),
        lrow("c1000000-0000-4000-8000-000000000002", "Acme Spring Water Co", "Jordan Reyes", "Follow-up", "Send revised quote", "2026-12-10T09:30", follow="2026-12-19", contact="Renee Calloway"),
        lrow("c1000000-0000-4000-8000-000000000003", "Acme Spring Water Co", "Jordan Reyes", "Email", "Emailed revised quote", "2026-12-12T14:00", contact="Renee Calloway"),
        lrow("c1000000-0000-4000-8000-000000000004", "Globex Bottling LLC", "Jordan Reyes", "Call", "Intro call, interested in two brewers", "2026-12-11T10:00", contact="Luis Batista", stage="Lead"),
        lrow("c1000000-0000-4000-8000-000000000005", "Globex Bottling LLC", "Jordan Reyes", "Follow-up", "Book the demo", "2026-12-11T10:30", follow="2026-12-20", contact="Luis Batista", stage="Lead"),
        lrow("c1000000-0000-4000-8000-000000000006", "Initech Office Park", "Casey Nolan", "Call", "Left a voicemail", "2026-12-11T11:00", contact="Peter Gibbons"),
        lrow("c1000000-0000-4000-8000-000000000007", "Initech Office Park", "Casey Nolan", "Follow-up", "Try the office manager", "2026-12-11T11:30", follow="2026-12-21", contact="Peter Gibbons"),
    ]
    la = [readonly("cr714_beveragelogid", "Uniqueidentifier"), strattr("cr714_name"), strattr("cr714_accountname"), strattr("cr714_repname", 80), strattr("cr714_contactname", 120),
          strattr("cr714_tele", 40), strattr("cr714_email", 100), optset("cr714_activitytype", [("Call", 1), ("Email", 2), ("Follow-up", 3)]),
          memo("cr714_notetext"), readonly("cr714_activitydate"), {"LogicalName": "cr714_followupdate", "AttributeType": "DateTime", "IsValidForCreate": True, "IsValidForUpdate": True},
          optset("cr714_status", [("Open", 1), ("Done", 2)]), optset("cr714_stage", STAGES), optset("cr714_mode", MODES), optset("cr714_type", TYPES),
          strattr("cr714_equipment", 1000), readonly("createdon"), readonly("modifiedon"), readonly("statecode", "State"), readonly("statuscode", "Status")]
    logmode = {
        "meta": {"app": "BevLytiq Sales Hub log-mode fixture", "org": ORG, "built": TODAY, "note": "All people, accounts and numbers are fake.", "logRows": len(lrows)},
        "tables": {
            "cr714_beveragelog": {"entitySet": "cr714_beveragelogs", "logical": "cr714_beveragelog", "idAttr": "cr714_beveragelogid", "nameAttr": "cr714_name", "attributes": la, "rows": lrows},
            "cr714_employeeinformation1": deals["tables"]["cr714_employeeinformation1"],
            "cr714_employeetable_crm_sync": deals["tables"]["cr714_employeetable_crm_sync"],
        },
    }
    write("mock-data-logmode.json", logmode)


if __name__ == "__main__":
    main()
