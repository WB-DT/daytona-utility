"""Extend the converted Action Tracker PBIP semantic model.

Adds:
- ACT_Facts (the ACT fact table)
- ACT_Facts_3Month_Only (upcoming 3 calendar months of facts)
- ACT_Org_Hierarchy (Rep, Manager, SR Manager, Department)
- ACT_Audit_Changes (flattened audit field changes built from ACT_Audits_Raw logic)
- Measures for lifecycle, audit coverage, reconciliation and forward view
- Relationships and model refs

The original Dataverse M sources are kept. Run after pbix2pbip.py and before report authoring.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEF = ROOT / "Action Tracker.SemanticModel" / "definition"


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.replace("\r\n", "\n").rstrip() + "\n", encoding="utf-8", newline="\n")


def q(name: str) -> str:
    return f"'{name}'" if re.search(r"[^A-Za-z0-9_]", name) else name


def measure(name: str, dax: str, fmt: str, folder: str, desc: str, multiline: bool = False) -> str:
    if "\n" in dax:
        multiline = True
    if multiline:
        body = "\n".join("\t\t\t" + line if line else "" for line in dax.split("\n"))
        return (
            f"\t/// {desc}\n"
            f"\tmeasure {q(name)} = ```\n{body}\n\t\t\t```\n"
            f"\t\tformatString: {fmt}\n"
            f"\t\tdisplayFolder: {q(folder)}\n"
        )
    return (
        f"\t/// {desc}\n"
        f"\tmeasure {q(name)} = {dax}\n"
        f"\t\tformatString: {fmt}\n"
        f"\t\tdisplayFolder: {q(folder)}\n"
    )


def column(name: str, data_type: str, source: str | None = None, *, hidden: bool = False,
           summarize: str = "none", fmt: str | None = None, desc: str | None = None) -> str:
    out = ""
    if desc:
        out += f"\t/// {desc}\n"
    out += f"\tcolumn {q(name)}\n"
    out += f"\t\tdataType: {data_type}\n"
    if fmt:
        out += f"\t\tformatString: {fmt}\n"
    if hidden:
        out += "\t\tisHidden\n"
    out += f"\t\tsummarizeBy: {summarize}\n"
    if source is not None:
        out += f"\t\tsourceColumn: {source}\n"
    return out + "\n"


# ---------------------------------------------------------------------------
# 1. Expressions: 3-month view and employee/org hierarchy source
# ---------------------------------------------------------------------------

EXPRESSIONS_APPEND = r'''
expression ACT_Facts_3Month_Raw =
		let
		    // Upcoming three calendar months (current month plus next two),
		    // derived from the ACT fact source so the schema always matches.
		    Source = ACT_Facts_Raw,

		    TodayUtc = Date.From(DateTimeZone.UtcNow()),

		    WindowStart = #date(Date.Year(TodayUtc), Date.Month(TodayUtc), 1),

		    WindowEnd = Date.AddMonths(WindowStart, 3),

		    AddedActivityDate = Table.AddColumn(
		        Source,
		        "ActivityDateOnly",
		        each try DateTime.Date(DateTimeZone.RemoveZone([FactActivityDate])) otherwise null,
		        type nullable date
		    ),

		    FilteredUpcoming = Table.SelectRows(
		        AddedActivityDate,
		        each [ActivityDateOnly] <> null
		            and [ActivityDateOnly] >= WindowStart
		            and [ActivityDateOnly] < WindowEnd
		    ),

		    AddedHorizonMonth = Table.AddColumn(
		        FilteredUpcoming,
		        "HorizonMonth",
		        each if [ActivityDateOnly] = null then "Unknown" else Date.ToText([ActivityDateOnly], "yyyy-MM"),
		        type text
		    ),

		    RemovedHelper = Table.RemoveColumns(AddedHorizonMonth, {"ActivityDateOnly"})
		in
		    RemovedHelper

	annotation PBI_ResultType = Table

expression ACT_Org_Hierarchy_Raw =
		let
		    // Pulls the ACT employee/org source when available. Column names are
		    // resolved from the response so a renamed lookup still maps cleanly.
		    OrgUrl = "https://org23279050.crm.dynamics.com",

		    ApiPath = "api/data/v9.2/",

		    EntitySet = "cr714_employeeinformation1s",

		    Source = fnGetDataversePages(OrgUrl, ApiPath, EntitySet, [], {}),

		    Columns = Table.ColumnNames(Source),

		    FormattedSuffix = "@OData.Community.Display.V1.FormattedValue",

		    PickColumn = (Candidates as list) as nullable text =>
		        let
		            Found = List.First(List.Select(Candidates, each List.Contains(Columns, _)), null)
		        in
		            Found,

		    RepColumn = PickColumn({"cr714_employeename" & FormattedSuffix, "cr714_employeename", "fullname" & FormattedSuffix, "fullname", "name"}),

		    ManagerColumn = PickColumn({"cr714_managerassigned" & FormattedSuffix, "cr714_managerassigned", "cr714_manager" & FormattedSuffix, "cr714_manager", "manager" & FormattedSuffix, "manager"}),

		    SrManagerColumn = PickColumn({"cr714_srmanager" & FormattedSuffix, "cr714_srmanager", "cr714_senior_manager" & FormattedSuffix, "cr714_senior_manager", "cr714_srmanagerassigned" & FormattedSuffix, "cr714_srmanagerassigned"}),

		    DepartmentColumn = PickColumn({"cr714_department" & FormattedSuffix, "cr714_department", "cr714_departmentname" & FormattedSuffix, "cr714_departmentname", "department" & FormattedSuffix, "department"}),

		    ValueFromColumn = (Row as record, ColumnName as nullable text) as nullable text =>
		        if ColumnName = null then
		            null
		        else
		            try Text.From(Record.FieldOrDefault(Row, ColumnName, null)) otherwise null,

		    AddedRep = Table.AddColumn(Source, "NormRep", each ValueFromColumn(_, RepColumn), type nullable text),

		    AddedManager = Table.AddColumn(AddedRep, "NormManager", each ValueFromColumn(_, ManagerColumn), type nullable text),

		    AddedSrManager = Table.AddColumn(AddedManager, "NormSR", each ValueFromColumn(_, SrManagerColumn), type nullable text),

		    AddedDepartment = Table.AddColumn(AddedSrManager, "NormDept", each ValueFromColumn(_, DepartmentColumn), type nullable text),

		    Selected = Table.SelectColumns(AddedDepartment, {"NormRep", "NormManager", "NormSR", "NormDept"}),

		    Renamed = Table.RenameColumns(Selected, {
		        {"NormRep", "Rep"},
		        {"NormManager", "Manager"},
		        {"NormSR", "SR Manager"},
		        {"NormDept", "Department"}
		    }),

		    CleanedRep = Table.TransformColumns(Renamed, {
		        {"Rep", each Text.Trim(try Text.From(_) otherwise ""), type text}
		    }),

		    NonBlank = Table.SelectRows(CleanedRep, each [Rep] <> "")
		in
		    NonBlank

	annotation PBI_ResultType = Table
'''

expressions = DEF / "expressions.tmdl"
text = expressions.read_text(encoding="utf-8").replace("\r\n", "\n")
text = re.sub(r"\n+expression ACT_Facts_3Month_Raw =.*?(?=\nexpression |\Z)", "\n", text, flags=re.S)
text = re.sub(r"\n+expression ACT_Org_Hierarchy_Raw =.*?(?=\nexpression |\Z)", "\n", text, flags=re.S)
write(expressions, text.rstrip() + "\n" + EXPRESSIONS_APPEND)


# ---------------------------------------------------------------------------
# 2. ACT_Facts
# ---------------------------------------------------------------------------

facts_measures = "".join([
    measure("Total Actions", "COUNTROWS(ACT_Facts)", "#,##0", "01 Headline",
            "All rows in the ACT fact table. One row is one tracked action."),
    measure("Actions with Audit", "COUNTROWS(FILTER(ACT_Facts, CALCULATE(COUNTROWS(ACT_Audits_Prepared)) > 0))",
            "#,##0", "02 Audit coverage", "Fact actions that have at least one matching audit log row."),
    measure("Actions without Audit", "[Total Actions] - [Actions with Audit]", "#,##0", "02 Audit coverage",
            "Fact actions with no matching audit log row."),
    measure("Audit Coverage %", "DIVIDE([Actions with Audit], [Total Actions])", "0.0%", "02 Audit coverage",
            "Share of fact actions that have at least one audit row."),
    measure("Actions with Finish Value",
            "COUNTROWS(FILTER(ACT_Facts, NOT ISBLANK(ACT_Facts[FactEffectiveAction]) && TRIM(ACT_Facts[FactEffectiveAction]) <> \"\"))",
            "#,##0", "03 Lifecycle", "Fact actions where an effective finish action is populated."),
    measure("Finish Coverage %", "DIVIDE([Actions with Finish Value], [Total Actions])", "0.0%", "03 Lifecycle",
            "Share of fact actions with a populated finish value."),
    measure("Avg Start to Finish Days", """AVERAGEX(
    FILTER(ACT_Facts, CALCULATE(COUNTROWS(ACT_Audits_Prepared)) > 0),
    VAR FirstAudit = CALCULATE(MIN(ACT_Audits_Prepared[createdon]))
    VAR LastAudit = CALCULATE(MAX(ACT_Audits_Prepared[createdon]))
    RETURN
        IF(NOT ISBLANK(FirstAudit) && NOT ISBLANK(LastAudit), DATEDIFF(FirstAudit, LastAudit, DAY))
)""", "#,##0.0", "03 Lifecycle",
            "Average days from the first audit row to the last audit row for each audited fact action."),
    measure("Active Reps", "DISTINCTCOUNT(ACT_Facts[AccountRep])", "#,##0", "01 Headline",
            "Distinct reps that appear on fact actions in the current filter context."),
    measure("Avg Actions per Rep", "DIVIDE([Total Actions], [Active Reps])", "#,##0.0", "01 Headline",
            "Average number of fact actions per active rep."),
    measure("Total Assigned", "COUNTROWS(ACT_Facts)", "#,##0", "04 Action counts",
            "Assigned fact actions in the current filter. One row is one assigned action."),
    measure("Emails Sent",
            "COUNTROWS(FILTER(ACT_Facts, CONTAINSSTRING(LOWER(ACT_Facts[ActivityType]), \"email\") || ACT_Facts[IsEmailActivityRaw] = \"Yes\" || ACT_Facts[IsEmailActivityRaw] = \"True\" || (NOT ISBLANK(ACT_Facts[EmailStatus]) && TRIM(ACT_Facts[EmailStatus]) <> \"\")))",
            "#,##0", "04 Action counts", "Fact actions with an email activity, email status or email flag."),
    measure("Notes Saved",
            "COUNTROWS(FILTER(ACT_Facts, NOT CONTAINSSTRING(LOWER(ACT_Facts[ActivityType]), \"email\") && NOT CONTAINSSTRING(LOWER(ACT_Facts[ActivityType]), \"mvgo\") && ((NOT ISBLANK(ACT_Facts[FactNoteText]) && TRIM(ACT_Facts[FactNoteText]) <> \"\") || CONTAINSSTRING(LOWER(ACT_Facts[ActivityType]), \"note\"))))",
            "#,##0", "04 Action counts", "Non-email fact actions with a saved note or a note activity."),
    measure("Actions Completed", "COUNTROWS(FILTER(ACT_Facts, ACT_Facts[FactEffectiveAction] = \"Completed\"))",
            "#,##0", "04 Action counts", "Fact actions with Effective Action set to Completed."),
    measure("Actions In Progress", "COUNTROWS(FILTER(ACT_Facts, ACT_Facts[FactEffectiveAction] = \"In Progress\"))",
            "#,##0", "04 Action counts", "Fact actions with Effective Action set to In Progress."),
    measure("Actions Pending", "COUNTROWS(FILTER(ACT_Facts, ACT_Facts[FactEffectiveAction] = \"Pending\"))",
            "#,##0", "04 Action counts", "Fact actions with Effective Action set to Pending."),
    measure("Email Opened", "COUNTROWS(FILTER(ACT_Facts, ACT_Facts[EmailStatus] = \"Opened\"))",
            "#,##0", "04 Action counts", "Fact actions with Email Status set to Opened."),
    measure("Email Replied", "COUNTROWS(FILTER(ACT_Facts, ACT_Facts[EmailStatus] = \"Replied\"))",
            "#,##0", "04 Action counts", "Fact actions with Email Status set to Replied."),
])

facts_columns = "".join([
    column("FactRecordID", "string", "FactRecordID", hidden=True, desc="Fact primary key (lowercase GUID)."),
    column("FactCreatedOn", "dateTime", "FactCreatedOn", fmt="mm/dd/yyyy", desc="Date the fact action was created."),
    column("FactCreatedBy", "string", "FactCreatedBy", desc="User who created the fact action."),
    column("AccountNumber", "string", "AccountNumber", desc="Account number for the action."),
    column("AccountRep", "string", "AccountRep", desc="Rep assigned on the fact action."),
    column("RepFromNote", "string", "RepFromNote", desc="Rep parsed from the source note."),
    column("FactAction", "string", "FactAction", desc="Action value stored on the fact row."),
    column("FactActionFromNoteTag", "string", "FactActionFromNoteTag", desc="Action tag parsed from the note."),
    column("FactEffectiveAction", "string", "FactEffectiveAction", desc="Effective finish action stored on the fact row."),
    column("FactActivityDate", "dateTime", "FactActivityDate", fmt="mm/dd/yyyy", desc="Date of the activity."),
    column("ActivityType", "string", "ActivityType", desc="Email, Call, Meeting, Task or source activity type."),
    column("IsEmailActivityRaw", "string", "IsEmailActivityRaw", hidden=True, desc="Raw email activity flag from the fact source."),
    column("EmailStatus", "string", "EmailStatus", desc="Email status for email activities."),
    column("FactNoteText", "string", "FactNoteText", hidden=True, desc="Saved note text for the fact action."),
    column("RecordStatus", "string", "RecordStatus", desc="Record status stored on the fact row."),
    column("RepKey", "string", "RepKey", hidden=True, desc="Normalized rep key used to join the org hierarchy."),
])

facts_m = '''let
    Source = ACT_Facts_Raw,
    AddedRepKey = Table.AddColumn(Source, "RepKey", each Text.Lower(Text.Trim(try Text.From([AccountRep]) otherwise "")), type text),
    SelectedColumns = Table.SelectColumns(
        AddedRepKey,
        {
            "FactRecordID", "FactCreatedOn", "FactCreatedBy", "AccountNumber",
            "AccountRep", "RepFromNote", "FactAction", "FactActionFromNoteTag",
            "FactEffectiveAction", "FactActivityDate", "ActivityType",
            "IsEmailActivityRaw", "EmailStatus", "FactNoteText", "RecordStatus", "RepKey"
        },
        MissingField.UseNull
    )
in
    SelectedColumns'''

facts_tmdl = (
    "/// ACT fact table. Grain: one row per tracked action.\n"
    "table ACT_Facts\n\n"
    + facts_measures
    + facts_columns
    + "\tpartition ACT_Facts = m\n\t\tmode: import\n\t\tsource =\n"
    + "\n".join("\t\t\t\t" + line for line in facts_m.split("\n"))
    + "\n\n\tannotation PBI_ResultType = Table\n"
)
write(DEF / "tables" / "ACT_Facts.tmdl", facts_tmdl)


# ---------------------------------------------------------------------------
# 3. ACT_Facts_3Month_Only
# ---------------------------------------------------------------------------

three_measures = "".join([
    measure("Upcoming 3 Month Actions", "COUNTROWS(ACT_Facts_3Month_Only)", "#,##0", "01 Headline",
            "Fact actions with an activity date in the current month or the next two calendar months."),
    measure("Upcoming 3 Month with Audit",
            """SUMX(
    ACT_Facts_3Month_Only,
    VAR CurrentFactID = ACT_Facts_3Month_Only[FactRecordID]
    RETURN
    IF(
        CALCULATE(
            COUNTROWS(ACT_Audits_Prepared),
            FILTER(ACT_Audits_Prepared, ACT_Audits_Prepared[FactRecordID] = CurrentFactID)
        ) > 0,
        1
    )
)""", "#,##0", "02 Audit coverage",
            "Upcoming 3-month fact actions that already have a matching audit row by FactRecordID."),
    measure("Upcoming 3 Month without Audit", "[Upcoming 3 Month Actions] - [Upcoming 3 Month with Audit]",
            "#,##0", "02 Audit coverage", "Upcoming 3-month fact actions with no matching audit row."),
    measure("Upcoming Audit Coverage %", "DIVIDE([Upcoming 3 Month with Audit], [Upcoming 3 Month Actions])",
            "0.0%", "02 Audit coverage", "Share of upcoming 3-month fact actions that have an audit row."),
    measure("Upcoming Share of Actions %", "DIVIDE([Upcoming 3 Month Actions], [Total Actions])",
            "0.0%", "01 Headline", "Upcoming 3-month actions as a share of all fact actions in scope."),
    measure("Upcoming Reps", "DISTINCTCOUNT(ACT_Facts_3Month_Only[AccountRep])", "#,##0", "01 Headline",
            "Distinct reps with actions in the upcoming 3-month window."),
    measure("Upcoming Emails Sent",
            "COUNTROWS(FILTER(ACT_Facts_3Month_Only, CONTAINSSTRING(LOWER(ACT_Facts_3Month_Only[ActivityType]), \"email\") || ACT_Facts_3Month_Only[IsEmailActivityRaw] = \"Yes\" || ACT_Facts_3Month_Only[IsEmailActivityRaw] = \"True\" || (NOT ISBLANK(ACT_Facts_3Month_Only[EmailStatus]) && TRIM(ACT_Facts_3Month_Only[EmailStatus]) <> \"\")))",
            "#,##0", "04 Action counts", "Upcoming 3-month facts with an email activity, email status or email flag."),
    measure("Upcoming Notes Saved",
            "COUNTROWS(FILTER(ACT_Facts_3Month_Only, NOT CONTAINSSTRING(LOWER(ACT_Facts_3Month_Only[ActivityType]), \"email\") && NOT CONTAINSSTRING(LOWER(ACT_Facts_3Month_Only[ActivityType]), \"mvgo\") && ((NOT ISBLANK(ACT_Facts_3Month_Only[FactNoteText]) && TRIM(ACT_Facts_3Month_Only[FactNoteText]) <> \"\") || CONTAINSSTRING(LOWER(ACT_Facts_3Month_Only[ActivityType]), \"note\"))))",
            "#,##0", "04 Action counts", "Upcoming 3-month facts with a saved note or a note activity."),
])

three_columns = "".join([
    column("FactRecordID", "string", "FactRecordID", hidden=True, desc="Fact primary key."),
    column("FactCreatedOn", "dateTime", "FactCreatedOn", fmt="mm/dd/yyyy", desc="Date the fact action was created."),
    column("FactCreatedBy", "string", "FactCreatedBy", desc="User who created the fact action."),
    column("AccountNumber", "string", "AccountNumber", desc="Account number for the action."),
    column("AccountRep", "string", "AccountRep", desc="Rep assigned on the fact action."),
    column("RepFromNote", "string", "RepFromNote", desc="Rep parsed from the source note."),
    column("FactAction", "string", "FactAction", desc="Action value stored on the fact row."),
    column("FactActionFromNoteTag", "string", "FactActionFromNoteTag", desc="Action tag parsed from the note."),
    column("FactEffectiveAction", "string", "FactEffectiveAction", desc="Effective finish action stored on the fact row."),
    column("FactActivityDate", "dateTime", "FactActivityDate", fmt="mm/dd/yyyy", desc="Date of the activity."),
    column("ActivityType", "string", "ActivityType", desc="Activity type."),
    column("IsEmailActivityRaw", "string", "IsEmailActivityRaw", hidden=True, desc="Raw email activity flag from the fact source."),
    column("EmailStatus", "string", "EmailStatus", desc="Email status for email activities."),
    column("FactNoteText", "string", "FactNoteText", hidden=True, desc="Saved note text for the fact action."),
    column("RecordStatus", "string", "RecordStatus", desc="Record status stored on the fact row."),
    column("HorizonMonth", "string", "HorizonMonth", desc="Activity month in yyyy-MM form inside the 3-month window."),
    column("RepKey", "string", "RepKey", hidden=True, desc="Normalized rep key used to join the org hierarchy."),
])

three_m = '''let
    Source = ACT_Facts_3Month_Raw,
    AddedRepKey = Table.AddColumn(Source, "RepKey", each Text.Lower(Text.Trim(try Text.From([AccountRep]) otherwise "")), type text),
    SelectedColumns = Table.SelectColumns(
        AddedRepKey,
        {
            "FactRecordID", "FactCreatedOn", "FactCreatedBy", "AccountNumber",
            "AccountRep", "RepFromNote", "FactAction", "FactActionFromNoteTag",
            "FactEffectiveAction", "FactActivityDate", "ActivityType",
            "IsEmailActivityRaw", "EmailStatus", "FactNoteText", "RecordStatus", "HorizonMonth", "RepKey"
        },
        MissingField.UseNull
    )
in
    SelectedColumns'''

three_tmdl = (
    "/// Upcoming 3 Month Only Fact Table. Grain: one row per upcoming action in the current plus next two calendar months.\n"
    "table ACT_Facts_3Month_Only\n\n"
    + three_measures
    + three_columns
    + "\tpartition ACT_Facts_3Month_Only = m\n\t\tmode: import\n\t\tsource =\n"
    + "\n".join("\t\t\t\t" + line for line in three_m.split("\n"))
    + "\n\n\tannotation PBI_ResultType = Table\n"
)
write(DEF / "tables" / "ACT_Facts_3Month_Only.tmdl", three_tmdl)


# ---------------------------------------------------------------------------
# 4. ACT_Org_Hierarchy
# ---------------------------------------------------------------------------

org_measures = "".join([
    measure("Org Reps", "DISTINCTCOUNT(ACT_Org_Hierarchy[RepKey])", "#,##0", "01 Headline",
            "Distinct reps in the org hierarchy in the current filter context."),
    measure("Reps with Upcoming Actions",
            "COUNTROWS(FILTER(VALUES(ACT_Org_Hierarchy[RepKey]), CALCULATE(COUNTROWS(ACT_Facts_3Month_Only)) > 0))",
            "#,##0", "01 Headline", "Reps with at least one action in the upcoming 3-month table."),
])

org_columns = "".join([
    column("RepKey", "string", "RepKey", hidden=True, desc="Normalized lowercase rep key."),
    column("Rep", "string", "Rep", desc="Rep name."),
    column("Manager", "string", "Manager", desc="Direct manager for the rep."),
    column("SR Manager", "string", "SR Manager", desc="Senior manager for the rep."),
    column("Department", "string", "Department", desc="Department for the rep."),
])

org_m = '''let
    Source = ACT_Org_Hierarchy_Raw,
    CleanSource = Table.TransformColumns(
        Source,
        {
            {"Manager", each if _ = null or Text.Trim(Text.From(_)) = "" then "Unassigned" else Text.Trim(Text.From(_)), type text},
            {"SR Manager", each if _ = null or Text.Trim(Text.From(_)) = "" then "Unassigned" else Text.Trim(Text.From(_)), type text},
            {"Department", each if _ = null or Text.Trim(Text.From(_)) = "" then "Unassigned" else Text.Trim(Text.From(_)), type text}
        }
    ),
    EmployeeReps = Table.SelectColumns(CleanSource, {"Rep"}),
    FactReps = Table.AddColumn(
        Table.SelectColumns(ACT_Facts_Raw, {"AccountRep"}),
        "Rep",
        each Text.Trim(try Text.From([AccountRep]) otherwise ""),
        type text
    ),
    FactRepList = Table.SelectColumns(Table.SelectRows(FactReps, each [Rep] <> ""), {"Rep"}),
    UpcomingReps = Table.AddColumn(
        Table.SelectColumns(ACT_Facts_3Month_Raw, {"AccountRep"}),
        "Rep",
        each Text.Trim(try Text.From([AccountRep]) otherwise ""),
        type text
    ),
    UpcomingRepList = Table.SelectColumns(Table.SelectRows(UpcomingReps, each [Rep] <> ""), {"Rep"}),
    AllReps = Table.Distinct(Table.Combine({EmployeeReps, FactRepList, UpcomingRepList}), {"Rep"}),
    AddedKey = Table.AddColumn(AllReps, "RepKey", each Text.Lower(Text.Trim([Rep])), type text),
    Deduped = Table.Distinct(AddedKey, {"RepKey"}),
    KeyedSource = Table.AddColumn(CleanSource, "RepKey", each Text.Lower(Text.Trim([Rep])), type text),
    Merged = Table.NestedJoin(Deduped, {"RepKey"}, KeyedSource, {"RepKey"}, "Org", JoinKind.LeftOuter),
    Expanded = Table.ExpandTableColumn(Merged, "Org", {"Manager", "SR Manager", "Department"}),
    Filled = Table.ReplaceValue(Expanded, null, "Unassigned", Replacer.ReplaceValue, {"Manager", "SR Manager", "Department"}),
    Selected = Table.SelectColumns(Filled, {"RepKey", "Rep", "Manager", "SR Manager", "Department"})
in
    Selected'''

org_tmdl = (
    "/// Org hierarchy dimension. Grain: one row per rep, with manager, senior manager and department.\n"
    "table ACT_Org_Hierarchy\n\n"
    + org_measures
    + org_columns
    + "\tpartition ACT_Org_Hierarchy = m\n\t\tmode: import\n\t\tsource =\n"
    + "\n".join("\t\t\t\t" + line for line in org_m.split("\n"))
    + "\n\n\tannotation PBI_ResultType = Table\n"
)
write(DEF / "tables" / "ACT_Org_Hierarchy.tmdl", org_tmdl)


# ---------------------------------------------------------------------------
# 5. ACT_Audit_Changes (flattened changes from the existing prepared-audit M)
# ---------------------------------------------------------------------------

audit_prepared_path = DEF / "tables" / "ACT_Audits_Prepared.tmdl"
audit_text = audit_prepared_path.read_text(encoding="utf-8").replace("\r\n", "\n")
marker = "\tpartition ACT_Audits_Prepared = m\n\t\tmode: import\n\t\tsource =\n"
start = audit_text.index(marker) + len(marker)
audit_m = audit_text[start:].rstrip()

# Add expansion steps before the final `in ReorderedColumns`.
in_token = "\t\t\t\tin\n"
in_index = audit_m.rfind(in_token)
if in_index == -1:
    raise SystemExit("Could not find final in/ReorderedColumns block in ACT_Audits_Prepared M code")
base_steps = audit_m[:in_index].rstrip()
new_steps = (
    ",\n"
    "\t\t\t\t    ExpandedChanges =\n"
    "\t\t\t\t        Table.ExpandTableColumn(\n"
    "\t\t\t\t            ReorderedColumns,\n"
    "\t\t\t\t            \"Changes\",\n"
    "\t\t\t\t            {\"Field\", \"OldValue\", \"NewValue\"},\n"
    "\t\t\t\t            {\"Field\", \"OldValue\", \"NewValue\"}\n"
    "\t\t\t\t        ),\n"
    "\t\t\t\t\n"
    "\t\t\t\t    SelectedChanges =\n"
    "\t\t\t\t        Table.SelectColumns(\n"
    "\t\t\t\t            ExpandedChanges,\n"
    "\t\t\t\t            {\"auditid\", \"FactRecordID\", \"createdon\", \"AuditUser\", \"Field\", \"OldValue\", \"NewValue\"},\n"
    "\t\t\t\t            MissingField.Ignore\n"
    "\t\t\t\t        )\n"
    "\t\t\t\tin\n"
    "\t\t\t\t    SelectedChanges"
)
changes_m = base_steps + new_steps

changes_measures = "".join([
    measure("Action Change Events", "COUNTROWS(ACT_Audit_Changes)", "#,##0", "01 Headline",
            "Flattened audit field-change rows for action fields (one row per changed field)."),
    measure("Actions with Action Changes", "DISTINCTCOUNT(ACT_Audit_Changes[FactRecordID])", "#,##0", "01 Headline",
            "Distinct fact IDs that have at least one action-field audit change."),
    measure("Trigger Changes", "COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_action\"))",
            "#,##0", "02 Field mix", "Audit changes to the cr714_action field."),
    measure("Action Tag Changes", "COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_actionfromnotetag\"))",
            "#,##0", "02 Field mix", "Audit changes to the cr714_actionfromnotetag field."),
    measure("Effective Action Changes", "COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_effectiveaction\"))",
            "#,##0", "02 Field mix", "Audit changes to the cr714_effectiveaction field."),
    measure("Latest Change Date", "MAX(ACT_Audit_Changes[createdon])", "mm/dd/yyyy", "03 Dates",
            "Most recent audit field change in context."),
])

changes_columns = "".join([
    column("auditid", "string", "auditid", hidden=True, desc="Audit row identifier."),
    column("FactRecordID", "string", "FactRecordID", hidden=True, desc="Fact row identifier from the audit object."),
    column("createdon", "dateTime", "createdon", fmt="mm/dd/yyyy", desc="Time of the audit change."),
    column("AuditUser", "string", "AuditUser", desc="User who made the audit change."),
    column("Field", "string", "Field", desc="Dataverse logical field name that changed."),
    column("OldValue", "string", "OldValue", desc="Value before the change."),
    column("NewValue", "string", "NewValue", desc="Value after the change."),
])

changes_tmdl = (
    "/// Audit action field changes. Grain: one row per changed field on an audit row.\n"
    "table ACT_Audit_Changes\n\n"
    + changes_measures
    + changes_columns
    + "\tpartition ACT_Audit_Changes = m\n\t\tmode: import\n\t\tsource =\n"
    + changes_m
    + "\n\n\tannotation PBI_ResultType = Table\n"
)
write(DEF / "tables" / "ACT_Audit_Changes.tmdl", changes_tmdl)


# ---------------------------------------------------------------------------
# 6. Add measures to ACT_Audits_Prepared
# ---------------------------------------------------------------------------

audit_measures = "".join([
    measure("Audit Log Rows", "COUNTROWS(ACT_Audits_Prepared)", "#,##0", "01 Headline",
            "All rows in the prepared Dataverse audit log."),
    measure("Audited Actions", "[Actions with Audit]", "#,##0", "01 Headline",
            "Distinct fact record IDs seen in the audit log."),
    measure("Audit Rows Matched to Fact",
            "COUNTROWS(FILTER(ACT_Audits_Prepared, NOT ISBLANK(RELATED(ACT_Facts[FactRecordID]))))",
            "#,##0", "02 Reconciliation", "Audit rows whose FactRecordID exists in the fact table."),
    measure("Audit Rows Missing in Fact", "[Audit Log Rows] - [Audit Rows Matched to Fact]",
            "#,##0", "02 Reconciliation", "Audit rows whose FactRecordID does not exist in the fact table."),
    measure("Audit Match Rate %", "DIVIDE([Audit Rows Matched to Fact], [Audit Log Rows])",
            "0.0%", "02 Reconciliation", "Share of audit rows that join to a fact row."),
    measure("Distinct Audit Users", "DISTINCTCOUNT(ACT_Audits_Prepared[AuditUser])", "#,##0", "01 Headline",
            "Distinct users that appear in the audit log in context."),
])
old_marker = "\t/// All rows in the prepared Dataverse audit log."
if old_marker in audit_text:
    old_start = audit_text.index(old_marker)
    old_end = audit_text.index("\n\tcolumn ", old_start)
    audit_text = audit_text[:old_start] + audit_text[old_end + 1:]
first_col = audit_text.find("\n\tcolumn ")
if first_col == -1:
    raise SystemExit("Could not find first column in ACT_Audits_Prepared.tmdl")
audit_text = audit_text[:first_col] + "\n" + audit_measures + audit_text[first_col:]
write(audit_prepared_path, audit_text)


# ---------------------------------------------------------------------------
# 7. Relationships and model refs
# ---------------------------------------------------------------------------

rels_path = DEF / "relationships.tmdl"
rels = rels_path.read_text(encoding="utf-8").replace("\r\n", "\n")
# Remove any previous version of our named relationships.
for name in ["ACT Facts to Org", "ACT 3 Month to Org", "ACT Facts to Audits", "ACT Facts to Audit Changes"]:
    rels = re.sub(rf"\n*relationship {q(name)}\n(?:\t.*\n?)*", "\n", rels)
new_rels = '''
relationship 'ACT Facts to Org'
	fromColumn: ACT_Facts.RepKey
	toColumn: ACT_Org_Hierarchy.RepKey

relationship 'ACT 3 Month to Org'
	fromColumn: ACT_Facts_3Month_Only.RepKey
	toColumn: ACT_Org_Hierarchy.RepKey

relationship 'ACT Facts to Audits'
	fromColumn: ACT_Audits_Prepared.FactRecordID
	toColumn: ACT_Facts.FactRecordID

relationship 'ACT Facts to Audit Changes'
	fromColumn: ACT_Audit_Changes.FactRecordID
	toColumn: ACT_Facts.FactRecordID
'''
write(rels_path, rels.rstrip() + "\n" + new_rels)

model_path = DEF / "model.tmdl"
model = model_path.read_text(encoding="utf-8").replace("\r\n", "\n")
for table in ["ACT_Facts", "ACT_Facts_3Month_Only", "ACT_Org_Hierarchy", "ACT_Audit_Changes"]:
    if f"ref table {table}" not in model:
        model = model.replace("ref cultureInfo en-US", f"ref table {table}\n\nref cultureInfo en-US")
write(model_path, model)

print("Model TMDL updated: ACT_Facts, ACT_Facts_3Month_Only, ACT_Org_Hierarchy, ACT_Audit_Changes + measures + relationships")
