"""Extend the Action Tracker PBIP semantic model with the reporting suite tables.

Adds sales, login/logout, calls, logistics, leads, workforce and source tables.
All new tables read the local test-data JSON files built by build_suite_data.py.
Also adds a friendly Field Label column to ACT_Audit_Changes and hides the raw
logical field name so the front end never shows cr714_ names.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEF = ROOT / "Action Tracker.SemanticModel" / "definition"
TABLES = DEF / "tables"


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").split("\n")]
    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8", newline="\n")


def q(name: str) -> str:
    return f"'{name}'" if re.search(r"[^A-Za-z0-9_]", name) else name


def measure(name: str, dax: str, fmt: str, folder: str, desc: str) -> str:
    if "\n" in dax:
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
           summarize: str = "none", fmt: str | None = None, desc: str | None = None,
           sort_by: str | None = None) -> str:
    out = ""
    if desc:
        out += f"\t/// {desc}\n"
    out += f"\tcolumn {q(name)}\n"
    out += f"\t\tdataType: {data_type}\n"
    if fmt:
        out += f"\t\tformatString: {fmt}\n"
    if sort_by:
        out += f"\t\tsortByColumn: {q(sort_by)}\n"
    if hidden:
        out += "\t\tisHidden\n"
    out += f"\t\tsummarizeBy: {summarize}\n"
    if source is not None:
        out += f"\t\tsourceColumn: {source}\n"
    return out + "\n"


def json_m(file_name: str, columns: list[tuple[str, str]]) -> str:
    lines = [
        "let",
        f'    Source = Json.Document(File.Contents(DataFolder & "/{file_name}")),',
        "    Rows = Table.FromRecords(Source),",
    ]
    step = "Rows"
    for name, typ in columns:
        if typ == "datetime":
            lines.append(
                f'    Parsed_{re.sub(r"[^A-Za-z0-9_]", "_", name)} = Table.TransformColumns({step}, {{{{"{name}", each try DateTimeZone.RemoveZone(DateTimeZone.From(Text.From(_))) otherwise null, type nullable datetime}}}}),'
            )
            step = f"Parsed_{re.sub(r'[^A-Za-z0-9_]', '_', name)}"
    type_map = {
        "datetime": "type nullable datetime",
        "string": "type text",
        "int64": "Int64.Type",
        "double": "type number",
        "boolean": "type logical",
    }
    pairs = ", ".join(f'{{"{name}", {type_map.get(typ, "type text")}}}' for name, typ in columns)
    lines.append(f"    Typed = Table.TransformColumnTypes({step}, {{{pairs}}}),")
    selected = ", ".join(f'"{name}"' for name, _ in columns)
    lines.append(f"    Selected = Table.SelectColumns(Typed, {{{selected}}}, MissingField.UseNull)")
    lines.append("in")
    lines.append("    Selected")
    return "\n".join(lines)


def build_table(table: str, desc: str, measures: list[tuple[str, str, str, str, str]],
                columns: list[tuple[str, str, str | None, dict]], file_name: str) -> str:
    out = f"/// {desc}\ntable {q(table)}\n\n"
    for m in measures:
        out += measure(*m)
    for name, typ, source, opts in columns:
        out += column(name, typ, source, **opts)
    m_code = json_m(file_name, [(name, typ) for name, typ, _, _ in columns])
    out += f"\tpartition {q(table)} = m\n\t\tmode: import\n\t\tsource =\n"
    out += "\n".join("\t\t\t\t" + line for line in m_code.split("\n"))
    out += "\n\n\tannotation PBI_ResultType = Table\n"
    return out


def c(name: str, typ: str, **opts) -> tuple[str, str, str | None, dict]:
    return (name, typ, name, opts)


# ---------------------------------------------------------------------------
# Sales
# ---------------------------------------------------------------------------
sales_measures = [
    ("12M Sales", "SUM(Sales[Sales])", "$#,##0", "01 Headline", "Total sales over the trailing 12 months."),
    ("12M Gross Profit", "SUM(Sales[GrossProfit])", "$#,##0", "01 Headline", "Total gross profit over the trailing 12 months."),
    ("Gross Margin %", "DIVIDE([12M Gross Profit], [12M Sales])", "0.0%", "01 Headline", "Gross profit divided by sales."),
    ("Sales Orders", "COUNTROWS(Sales)", "#,##0", "01 Headline", "Invoice line count in the sales table."),
    ("Active Accounts", "DISTINCTCOUNT(Sales[OrderAccount])", "#,##0", "01 Headline", "Accounts with at least one sale in context."),
    ("Avg Order Value", "DIVIDE([12M Sales], [Sales Orders])", "$#,##0", "02 Averages", "Sales divided by invoice line count."),
    ("Sales per Rep", "DIVIDE([12M Sales], DISTINCTCOUNT(Sales[SalesRep]))", "$#,##0", "02 Averages", "Sales divided by distinct reps in context."),
    ("Sales per Account", "DIVIDE([12M Sales], [Active Accounts])", "$#,##0", "02 Averages", "Sales divided by active accounts."),
    ("Sales Reps", "DISTINCTCOUNT(Sales[SalesRep])", "#,##0", "01 Headline", "Distinct reps with sales in context."),
    ("Sales Last 30 Days", "CALCULATE([12M Sales], Sales[InvoiceDate] >= MAX(Sales[InvoiceDate]) - 29)", "$#,##0", "03 Recency", "Sales in the last 30 days of the latest invoice date in context."),
]
sales_columns = [
    c("OrderNumber", "string", desc="Sales order line number."),
    c("InvoiceDate", "datetime", fmt="mm/dd/yyyy", desc="Invoice date."),
    c("InvoiceMonth", "string", desc="Invoice month in yyyy-MM form."),
    c("OrderAccount", "string", desc="Account number on the invoice."),
    c("ItemID", "string", desc="Item identifier."),
    c("SalesRep", "string", desc="Rep on the invoice."),
    c("SalesRepKey", "string", hidden=True, desc="Normalized rep key used to join Sales to Sales Reps and ACT_Org_Hierarchy."),
    c("Action", "string", desc="Action on the account at the time of the sale."),
    c("Status", "string", desc="Action status on the account at the time of the sale."),
    c("DeliveryMode", "string", desc="Route Delivery, Will Call, Direct Ship or Courier."),
    c("Route", "string", desc="Delivery route."),
    c("DeliveryAddress", "string", desc="Delivery address."),
    c("Sales", "double", fmt="$#,##0.00", summarize="sum", desc="Invoice line sales amount."),
    c("GrossProfit", "double", fmt="$#,##0.00", summarize="sum", desc="Invoice line gross profit."),
    c("MarginPct", "double", fmt="0.0%", summarize="average", desc="Gross profit divided by sales."),
]
write(TABLES / "Sales.tmdl", build_table(
    "Sales", "12-month sales fact. Grain: one row per invoice line. Local test rows use the Employee HUB sales schema and relationships.",
    sales_measures, sales_columns, "sales.json"))

write(TABLES / "Customers.tmdl", build_table(
    "Customers", "Customer dimension. Grain: one row per account.",
    [("Customers", "DISTINCTCOUNT(Customers[Account Number])", "#,##0", "01 Headline", "Distinct accounts in context.")],
    [c("Account Number", "string"), c("Account Name", "string"), c("Address", "string"), c("City", "string"),
     c("State", "string"), c("Zip", "string"), c("Phone", "string"), c("Email", "string"),
     c("Classification", "string"), c("Sales Rep", "string"), c("Rep Group", "string")],
    "customers.json"))

write(TABLES / "Sales Reps.tmdl", build_table(
    "Sales Reps", "Sales rep dimension. Grain: one row per rep.",
    [("Sales Rep Count", "COUNTROWS('Sales Reps')", "#,##0", "01 Headline", "Reps in the sales rep dimension.")],
    [c("RepKey", "string", hidden=True, desc="Normalized rep key used to join Sales Reps to Sales and ACT_Org_Hierarchy."),
     c("Rep Name", "string"), c("Rep Group", "string"), c("Manager", "string"), c("SR Manager", "string"),
     c("Department", "string"), c("Status", "string")],
    "sales_reps.json"))

write(TABLES / "Items.tmdl", build_table(
    "Items", "Item dimension. Grain: one row per item.",
    [("Items", "COUNTROWS(Items)", "#,##0", "01 Headline", "Items in the item dimension.")],
    [c("Item ID", "string"), c("Item Name", "string"), c("Item Group", "string"),
     c("Unit Cost", "double", fmt="$#,##0.00"), c("Unit Price", "double", fmt="$#,##0.00")],
    "items.json"))

write(TABLES / "Calendar.tmdl", build_table(
    "Calendar", "Date dimension for the 12-month sales window. Grain: one row per day.",
    [("Calendar Days", "COUNTROWS(Calendar)", "#,##0", "01 Headline", "Days in the sales calendar.")],
    [c("Date", "datetime", fmt="mm/dd/yyyy"), c("Year", "int64"), c("Month Number", "int64"),
     c("Month Name", "string", sort_by="Month Sort"), c("Month Key", "string"), c("Quarter", "string"),
     c("Month Sort", "int64")],
    "calendar.json"))

# ---------------------------------------------------------------------------
# Logins
# ---------------------------------------------------------------------------
login_measures = [
    ("Login Rows", "COUNTROWS(Logins)", "#,##0", "01 Headline", "Login/logout rows in context."),
    ("Latest Login Date", "MAX(Logins[LoginDate])", "mm/dd/yyyy", "01 Headline", "Latest login date in the local data."),
    ("Logged In Today", "VAR Latest = MAX(Logins[LoginDate]) RETURN CALCULATE(DISTINCTCOUNT(Logins[AgentName]), Logins[LoginDate] = Latest)", "#,##0", "01 Headline", "Agents with a login on the latest data day. In a live refresh this is today."),
    ("Login Days", "DISTINCTCOUNT(Logins[LoginDate])", "#,##0", "01 Headline", "Distinct login dates in context."),
    ("Avg Hours Worked", "AVERAGE(Logins[HoursWorked])", "0.0", "02 Shift quality", "Average hours worked per login row."),
    ("Short Shifts", "COUNTROWS(FILTER(Logins, Logins[ShiftFlag] = \"Short\")) + 0", "#,##0", "02 Shift quality", "Login rows flagged as a short shift."),
    ("Extended Shifts", "COUNTROWS(FILTER(Logins, Logins[ShiftFlag] = \"Extended\")) + 0", "#,##0", "02 Shift quality", "Login rows flagged as an extended shift."),
    ("Still Logged In", "COUNTROWS(FILTER(Logins, Logins[IsLatestDay] = TRUE() && (ISBLANK(Logins[LogoutTime]) || Logins[LogoutTime] = \"\"))) + 0", "#,##0", "02 Shift quality", "Rows on the latest day with no logout time."),
]
login_columns = [
    c("LoginDate", "datetime", fmt="mm/dd/yyyy", desc="Login date."),
    c("LoginMonth", "string", desc="Login month in yyyy-MM form."),
    c("Year", "int64", desc="Login year."),
    c("AgentName", "string", desc="Agent name."),
    c("LoginTime", "string", desc="Login time in HH:MM form."),
    c("LogoutTime", "string", desc="Logout time in HH:MM form."),
    c("HoursWorked", "double", fmt="0.00", summarize="average", desc="Hours worked."),
    c("ShiftFlag", "string", desc="Regular, Short or Extended."),
    c("IsLatestDay", "boolean", desc="True on the latest data day."),
]
write(TABLES / "Logins.tmdl", build_table(
    "Logins", "Login/logout fact. Grain: one row per agent login session. Latest local day is 2026-07-29.",
    login_measures, login_columns, "logins.json"))

write(TABLES / "Login Monthly.tmdl", build_table(
    "Login Monthly", "Monthly login summary. Grain: one row per month.",
    [("Monthly Logins", "SUM('Login Monthly'[Logins])", "#,##0", "01 Headline", "Login rows in the month."),
     ("Monthly Agents", "AVERAGE('Login Monthly'[Agents])", "#,##0", "01 Headline", "Average distinct agents per month."),
     ("Monthly Avg Hours", "AVERAGE('Login Monthly'[AvgHours])", "0.0", "01 Headline", "Average hours worked per login row in the month.")],
    [c("MonthKey", "string"), c("MonthName", "string", sort_by="MonthKey"), c("Year", "int64"), c("MonthNumber", "int64"),
     c("Logins", "int64", summarize="sum"), c("Agents", "int64", summarize="sum"),
     c("AvgHours", "double", fmt="0.00"), c("ShortShifts", "int64", summarize="sum"),
     c("ExtendedShifts", "int64", summarize="sum")],
    "login_monthly.json"))

# ---------------------------------------------------------------------------
# Calls
# ---------------------------------------------------------------------------
call_measures = [
    ("Total Calls", "SUM(Calls[Calls])", "#,##0", "01 Headline", "Total calls in context."),
    ("Inbound Calls", "CALCULATE([Total Calls], KEEPFILTERS(Calls[Direction] = \"Inbound\")) + 0", "#,##0", "01 Headline", "Inbound calls."),
    ("Outbound Calls", "CALCULATE([Total Calls], KEEPFILTERS(Calls[Direction] = \"Outbound\")) + 0", "#,##0", "01 Headline", "Outbound calls."),
    ("Established Calls", "CALCULATE([Total Calls], KEEPFILTERS(Calls[Result] = \"Established\")) + 0", "#,##0", "02 Outcomes", "Calls with an established result."),
    ("Missed Calls", "CALCULATE([Total Calls], KEEPFILTERS(Calls[Result] = \"Missed\")) + 0", "#,##0", "02 Outcomes", "Calls with a missed result."),
    ("Answer Rate %", "DIVIDE([Established Calls], [Total Calls], 0)", "0.0%", "02 Outcomes", "Established calls divided by total calls."),
    ("Call Minutes", "SUM(Calls[DurationMinutes])", "#,##0.0", "02 Outcomes", "Total call duration in minutes."),
    ("Avg Call Minutes", "DIVIDE([Call Minutes], [Total Calls])", "0.00", "02 Outcomes", "Average call duration in minutes."),
    ("Call Reps", "DISTINCTCOUNT(Calls[RepName])", "#,##0", "01 Headline", "Distinct reps with calls in context."),
]
call_columns = [
    c("CallMonth", "string", desc="Call month in yyyy-MM form."),
    c("CallDate", "datetime", fmt="mm/dd/yyyy", desc="First day of the call month; joins Calls to Calendar."),
    c("CallKey", "string", hidden=True, desc="Unique month x rep x direction x result key."),
    c("RepName", "string", desc="Rep or owner name."),
    c("Direction", "string", desc="Inbound or Outbound."),
    c("Result", "string", desc="Established, Missed or No Answer."),
    c("Calls", "int64", summarize="sum", desc="Number of calls."),
    c("DurationMinutes", "double", fmt="#,##0.0", summarize="sum", desc="Total call duration in minutes."),
    c("RingSeconds", "double", fmt="#,##0", summarize="sum", desc="Total ring time in seconds."),
    c("WrapSeconds", "double", fmt="#,##0", summarize="sum", desc="Total wrap time in seconds."),
]
write(TABLES / "Calls.tmdl", build_table(
    "Calls", "Call summary from the Employee HUB CSW Calls table. Grain: month x rep x direction x result.",
    call_measures, call_columns, "calls.json"))

write(TABLES / "Call Hours.tmdl", build_table(
    "Call Hours", "Calls by month and hour of day. Grain: one row per call month x hour. Joins Calendar on CallDate.",
    [("Hour Calls", "SUM('Call Hours'[Calls])", "#,##0", "01 Headline", "Calls in the hour bucket."),
     ("Hour Minutes", "SUM('Call Hours'[DurationMinutes])", "#,##0.0", "01 Headline", "Call minutes in the hour bucket.")],
    [c("CallMonth", "string", desc="Call month in yyyy-MM form."),
     c("CallDate", "datetime", fmt="mm/dd/yyyy", desc="First day of the call month; joins Call Hours to Calendar."),
     c("CallHour", "int64"), c("Calls", "int64", summarize="sum"),
     c("DurationMinutes", "double", fmt="#,##0.0", summarize="sum")],
    "call_hours.json"))

# ---------------------------------------------------------------------------
# Logistics and Leads
# ---------------------------------------------------------------------------
logistics_measures = [
    ("Logistics Logs", "COUNTROWS(Logistics)", "#,##0", "01 Headline", "Logistics log rows in context."),
    ("Completed Logs", "COUNTROWS(FILTER(Logistics, Logistics[Status] = \"Completed\"))", "#,##0", "01 Headline", "Logs with Completed status."),
    ("Escalated Logs", "COUNTROWS(FILTER(Logistics, CONTAINSSTRING(Logistics[Status], \"Escalated\")))", "#,##0", "02 Status", "Logs with an escalated status."),
    ("Sent Back Logs", "COUNTROWS(FILTER(Logistics, Logistics[Status] = \"Sent Back\"))", "#,##0", "02 Status", "Logs sent back for correction."),
    ("Completion Rate %", "DIVIDE([Completed Logs], [Logistics Logs])", "0.0%", "01 Headline", "Completed logs divided by all logs."),
    ("Avg Completion Hours", "AVERAGE(Logistics[CompletionHours])", "#,##0.0", "01 Headline", "Average hours from start to completion."),
    ("Coaching Opps", "COUNTROWS(FILTER(Logistics, Logistics[CoachingOpp] = \"True\" || Logistics[CoachingOpp] = \"true\"))", "#,##0", "02 Status", "Logs flagged as a coaching opportunity."),
]
logistics_columns = [
    c("LogDate", "string", desc="Log date."), c("LogMonth", "string", desc="Log month in yyyy-MM form."),
    c("Rep", "string", desc="Rep on the log."), c("AccountNumber", "string", desc="Account number."),
    c("Status", "string", desc="Log status."), c("IssueType", "string", desc="Issue type."),
    c("Process", "string", desc="Process."), c("Warehouse", "string", desc="Warehouse."),
    c("CompletionHours", "double", fmt="#,##0.0", summarize="average", desc="Hours from start to completion."),
    c("CoachingOpp", "string", desc="Coaching opportunity flag."), c("Description", "string", desc="Log description."),
    c("SalesOrderNumber", "string", desc="Sales order number."),
]
write(TABLES / "Logistics.tmdl", build_table(
    "Logistics", "Logistics log from the Employee HUB. Grain: one row per log. Local extract keeps the most recent 2,000 rows.",
    logistics_measures, logistics_columns, "logistics.json"))

leads_measures = [
    ("Total Leads", "SUM(Leads[Leads])", "#,##0", "01 Headline", "Total leads in context."),
    ("Converted Leads", "CALCULATE([Total Leads], Leads[Converted] = TRUE())", "#,##0", "01 Headline", "Leads converted to accounts."),
    ("Lead Conversion %", "DIVIDE([Converted Leads], [Total Leads])", "0.0%", "01 Headline", "Converted leads divided by total leads."),
    ("Quoted Leads", "CALCULATE([Total Leads], Leads[Quote] = TRUE())", "#,##0", "02 Flags", "Leads flagged with a quote."),
    ("Large Opp Leads", "CALCULATE([Total Leads], Leads[LargeOpp] = TRUE())", "#,##0", "02 Flags", "Leads flagged as a large opportunity."),
    ("Lead Reps", "DISTINCTCOUNT(Leads[AssignedRep])", "#,##0", "01 Headline", "Distinct reps with leads in context."),
]
leads_columns = [
    c("UploadDate", "string", desc="Lead upload date."), c("AssignedRep", "string", desc="Assigned rep."),
    c("Action", "string", desc="Lead action."), c("Region", "string", desc="Region."),
    c("Quote", "boolean", desc="Quote flag."), c("LargeOpp", "boolean", desc="Large opportunity flag."),
    c("Converted", "boolean", desc="Converted to account flag."), c("Leads", "int64", summarize="sum", desc="Lead count."),
]
write(TABLES / "Leads.tmdl", build_table(
    "Leads", "Leads from the Employee HUB. Grain: upload date x rep x action x region x flags.",
    leads_measures, leads_columns, "leads.json"))

# ---------------------------------------------------------------------------
# Workforce
# ---------------------------------------------------------------------------
write(TABLES / "Employees.tmdl", build_table(
    "Employees", "Employee information from the Employee HUB. Grain: one row per employee.",
    [("Employees", "COUNTROWS(Employees)", "#,##0", "01 Headline", "Employees in context."),
     ("Active Employees", "COUNTROWS(FILTER(Employees, Employees[Status] = \"Active\"))", "#,##0", "01 Headline", "Employees with Active status."),
     ("Inactive Employees", "COUNTROWS(FILTER(Employees, Employees[Status] = \"Inactive\"))", "#,##0", "01 Headline", "Employees with Inactive status."),
     ("Departments", "DISTINCTCOUNT(Employees[Department])", "#,##0", "01 Headline", "Distinct departments.")],
    [c("Employee Name", "string"), c("Login Name", "string"), c("Status", "string"), c("Manager", "string"),
     c("SR Manager", "string"), c("Department", "string"), c("Title", "string"), c("Shift", "string"),
     c("Break", "string"), c("Supervisors", "string"), c("Backup CSR", "string"), c("Email", "string"),
     c("Phone Extension", "string"), c("Start Date", "string"), c("Location", "string"), c("City", "string")],
    "employees.json"))

write(TABLES / "Time Off.tmdl", build_table(
    "Time Off", "Time off requests from the Table Examples workbook. Grain: one row per request. Local extract keeps the most recent 2,000 rows.",
    [("Time Off Requests", "COUNTROWS('Time Off')", "#,##0", "01 Headline", "Time off requests in context."),
     ("PTO Hours", "SUM('Time Off'[PTOHours])", "#,##0.0", "01 Headline", "Total PTO hours requested."),
     ("Approved Time Off", "COUNTROWS(FILTER('Time Off', 'Time Off'[ManagerApproval] = \"Yes\"))", "#,##0", "02 Approval", "Requests approved by the manager."),
     ("Time Off Approval %", "DIVIDE([Approved Time Off], [Time Off Requests])", "0.0%", "02 Approval", "Approved requests divided by all requests."),
     ("Completed Time Off", "COUNTROWS(FILTER('Time Off', 'Time Off'[Completed] = \"Yes\"))", "#,##0", "02 Approval", "Requests marked completed.")],
    [c("RequestID", "string"), c("CreatedOn", "datetime", fmt="mm/dd/yyyy"), c("StartTime", "datetime", fmt="mm/dd/yyyy"),
     c("CompletionTime", "datetime", fmt="mm/dd/yyyy"), c("EmployeeName", "string"), c("Email", "string"),
     c("Department", "string"), c("LeaveType", "string"), c("PTOHours", "double", fmt="#,##0.0", summarize="sum"),
     c("RequestDates", "string"), c("ManagerApproval", "string"), c("ApprovalNotes", "string"),
     c("Completed", "string"), c("Occurrence", "string"), c("RequestNotes", "string")],
    "time_off.json"))

write(TABLES / "Approvals.tmdl", build_table(
    "Approvals", "Approval workflow rows from the Table Examples workbook. Grain: one row per approval.",
    [("Approvals", "COUNTROWS(Approvals)", "#,##0", "01 Headline", "Approval rows in context."),
     ("Approved Approvals", "COUNTROWS(FILTER(Approvals, CONTAINSSTRING(Approvals[Result], \"Approved\")))", "#,##0", "01 Headline", "Approvals with an approved result."),
     ("Pending Approvals", "COUNTROWS(FILTER(Approvals, Approvals[Status] <> \"Completed\"))", "#,##0", "02 Status", "Approvals not yet completed."),
     ("Approval Rate %", "DIVIDE([Approved Approvals], [Approvals])", "0.0%", "01 Headline", "Approved approvals divided by all approvals.")],
    [c("ApprovalID", "string"), c("CreatedOn", "datetime", fmt="mm/dd/yyyy"), c("CompletedOn", "datetime", fmt="mm/dd/yyyy"),
     c("Status", "string"), c("Result", "string"), c("Priority", "string"), c("RequestType", "string"),
     c("OwnerName", "string"), c("RepName", "string"), c("ApprovalStatus", "string"), c("Details", "string")],
    "approvals.json"))

write(TABLES / "Performance Reviews.tmdl", build_table(
    "Performance Reviews", "Performance review rows from the Table Examples workbook. Grain: one row per review.",
    [("Performance Reviews", "COUNTROWS('Performance Reviews')", "#,##0", "01 Headline", "Performance reviews in context."),
     ("Exceeds Ratings", "COUNTROWS(FILTER('Performance Reviews', 'Performance Reviews'[OverallRating] = \"exceeds\"))", "#,##0", "01 Headline", "Reviews with an exceeds rating."),
     ("Review Outbound Calls", "SUM('Performance Reviews'[OutboundCalls])", "#,##0", "02 Metrics", "Outbound calls recorded on reviews."),
     ("Avg Review Outbound Calls", "AVERAGE('Performance Reviews'[OutboundCalls])", "#,##0", "02 Metrics", "Average outbound calls per review.")],
    [c("EmployeeName", "string"), c("ReviewDate", "string"), c("ReviewType", "string"), c("Department", "string"),
     c("JobTitle", "string"), c("Manager", "string"), c("OverallRating", "string"),
     c("OutboundCalls", "double", fmt="#,##0", summarize="sum"), c("YearlyOpportunities", "double", fmt="#,##0"),
     c("MonthlyOpportunities", "double", fmt="#,##0"), c("ActionPlan", "string"), c("ApprovalStatus", "string"),
     c("ReviewerComments", "string"), c("FinalSummary", "string")],
    "performance_reviews.json"))

write(TABLES / "MVGO Requests.tmdl", build_table(
    "MVGO Requests", "MVGO manual requests from the MVGO Counts workbook. Grain: one row per request. Local extract keeps the most recent 5,000 rows.",
    [("MVGO Requests", "COUNTROWS('MVGO Requests')", "#,##0", "01 Headline", "MVGO manual requests in context."),
     ("MVGO Reps", "DISTINCTCOUNT('MVGO Requests'[EmployeeName])", "#,##0", "01 Headline", "Distinct reps that submitted MVGO requests."),
     ("MVGO Accounts", "DISTINCTCOUNT('MVGO Requests'[Company])", "#,##0", "01 Headline", "Distinct companies on MVGO requests."),
     ("MVGO Notes Saved", "COUNTROWS(FILTER('MVGO Requests', NOT ISBLANK('MVGO Requests'[Notes]) && TRIM('MVGO Requests'[Notes]) <> \"\"))", "#,##0", "01 Headline", "MVGO requests with a saved request note."),
     ("MVGO Notes Saved %", "DIVIDE([MVGO Notes Saved], [MVGO Requests])", "0.0%", "02 Status", "Share of MVGO requests with a saved note."),
     ("MVGO Action Requests", "COUNTROWS(FILTER('MVGO Requests', NOT ISBLANK('MVGO Requests'[RequestedAction]) && TRIM('MVGO Requests'[RequestedAction]) <> \"Unspecified\"))", "#,##0", "01 Headline", "Requests with a requested action other than Unspecified."),
     ("MVGO Category Requests", "COUNTROWS(FILTER('MVGO Requests', NOT ISBLANK('MVGO Requests'[CategoryOpportunity]) && TRIM('MVGO Requests'[CategoryOpportunity]) <> \"\"))", "#,##0", "01 Headline", "Requests with at least one category opportunity."),
     ("MVGO Pricing Concerns", "COUNTROWS(FILTER('MVGO Requests', CONTAINSSTRING(LOWER('MVGO Requests'[Concern]), \"pricing\")))", "#,##0", "02 Status", "Requests with Pricing in the concern field."),
     ("MVGO Completed", "COUNTROWS(FILTER('MVGO Requests', NOT ISBLANK('MVGO Requests'[CompletionTime])))", "#,##0", "02 Status", "Requests with a completion time."),
     ("MVGO Completion %", "DIVIDE([MVGO Completed], [MVGO Requests])", "0.0%", "02 Status", "Completed requests divided by all requests."),
     ("MVGO Active", "COUNTROWS(FILTER('MVGO Requests', 'MVGO Requests'[Status] = \"Active\"))", "#,##0", "02 Status", "Requests with Active status.")],
    [c("RequestID", "string", hidden=True, desc="MVGO request key."),
     c("RequestDate", "datetime", fmt="mm/dd/yyyy"), c("RequestMonth", "string"),
     c("EmployeeName", "string"), c("Company", "string"),
     c("AccountNumber", "string"), c("RequestedAction", "string"), c("CategoryOpportunity", "string"),
     c("PrimaryCategory", "string"), c("Concern", "string"), c("PrimaryConcern", "string"),
     c("Status", "string"), c("StartTime", "datetime", fmt="mm/dd/yyyy"),
     c("CompletionTime", "datetime", fmt="mm/dd/yyyy"), c("Notes", "string")],
    "mvgo_requests.json"))

write(TABLES / "Prospecting.tmdl", build_table(
    "Prospecting", "Prospecting dataset from the Prospecting Dataset workbook. Grain: one row per account action. Local extract keeps the most recent 1,000 rows.",
    [("Prospecting Accounts", "COUNTROWS(Prospecting)", "#,##0", "01 Headline", "Prospecting rows in context."),
     ("Prospecting Reps", "DISTINCTCOUNT(Prospecting[Rep])", "#,##0", "01 Headline", "Distinct reps in prospecting."),
     ("Prospecting Actions", "DISTINCTCOUNT(Prospecting[Action])", "#,##0", "01 Headline", "Distinct prospecting actions.")],
    [c("CreatedOn", "datetime", fmt="mm/dd/yyyy"), c("AccountNumber", "string"), c("AccountName", "string"),
     c("Rep", "string"), c("Action", "string"), c("ActionMessage", "string"), c("HelpStatus", "string"),
     c("RecordStatus", "string"), c("FollowUp", "string"), c("Team", "string"), c("Classification", "string"),
     c("Email", "string"), c("Phone", "string")],
    "prospecting.json"))

write(TABLES / "Data Sources.tmdl", build_table(
    "Data Sources", "Source catalog for the reporting suite. Grain: one row per source table.",
    [("Data Sources", "COUNTROWS('Data Sources')", "#,##0", "01 Headline", "Source tables in the catalog."),
     ("Source Rows", "SUM('Data Sources'[Rows])", "#,##0", "01 Headline", "Total source rows across catalog entries.")],
    [c("Source", "string"), c("File", "string"), c("Table", "string"), c("Rows", "int64", fmt="#,##0", summarize="sum"),
     c("Columns", "int64", fmt="#,##0", summarize="sum"), c("Refresh", "string"), c("Notes", "string")],
    "data_sources.json"))

write(TABLES / "Report Catalog.tmdl", build_table(
    "Report Catalog", "Page, field and measure catalog for the Garage and Avaya reports that were ingested as metadata.",
    [("Catalog Items", "COUNTROWS('Report Catalog')", "#,##0", "01 Headline", "Pages, fields and measures in the report catalog.")],
    [c("Source", "string"), c("Report", "string"), c("Kind", "string"), c("Name", "string"), c("Detail", "string")],
    "report_catalog.json"))

# ---------------------------------------------------------------------------
# Normalize ACT_Audit_Changes: friendly Field Label, hide raw Field
# ---------------------------------------------------------------------------
changes_path = TABLES / "ACT_Audit_Changes.tmdl"
changes = changes_path.read_text(encoding="utf-8").replace("\r\n", "\n")
changes = changes.replace(
    "\t/// Audit changes to the cr714_action field.\n\tmeasure 'Trigger Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_action\"))",
    "\t/// Audit changes to the Action field.\n\tmeasure 'Trigger Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field Label] = \"Action\"))",
)
changes = changes.replace(
    "\t/// Audit changes to the cr714_actionfromnotetag field.\n\tmeasure 'Action Tag Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_actionfromnotetag\"))",
    "\t/// Audit changes to the Action Tag field.\n\tmeasure 'Action Tag Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field Label] = \"Action Tag\"))",
)
changes = changes.replace(
    "\t/// Audit changes to the cr714_effectiveaction field.\n\tmeasure 'Effective Action Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field] = \"cr714_effectiveaction\"))",
    "\t/// Audit changes to the Effective Action field.\n\tmeasure 'Effective Action Changes' = COUNTROWS(FILTER(ACT_Audit_Changes, ACT_Audit_Changes[Field Label] = \"Effective Action\"))",
)
# Hide raw Field column.
changes = changes.replace(
    "\t/// Dataverse logical field name that changed.\n\tcolumn Field\n\t\tdataType: string\n\t\tsummarizeBy: none\n\t\tsourceColumn: Field\n",
    "\t/// Dataverse logical field name that changed. Hidden from the report.\n\tcolumn Field\n\t\tdataType: string\n\t\tisHidden\n\t\tsummarizeBy: none\n\t\tsourceColumn: Field\n",
)
# Add calculated Field Label column before OldValue if not present.
if "column 'Field Label'" not in changes:
    label_col = (
        "\t/// Friendly field name shown in the report.\n"
        "\tcolumn 'Field Label' = SWITCH(ACT_Audit_Changes[Field], \"cr714_action\", \"Action\", \"cr714_actionfromnotetag\", \"Action Tag\", \"cr714_effectiveaction\", \"Effective Action\", ACT_Audit_Changes[Field])\n"
        "\t\tdataType: string\n"
        "\t\tsummarizeBy: none\n\n"
    )
    changes = changes.replace("\t/// Value before the change.\n\tcolumn OldValue", label_col + "\t/// Value before the change.\n\tcolumn OldValue")
write(changes_path, changes)

# ---------------------------------------------------------------------------
# Relationships and model refs
# ---------------------------------------------------------------------------
rels_path = DEF / "relationships.tmdl"
rels = rels_path.read_text(encoding="utf-8").replace("\r\n", "\n")
new_rels = [
    ("Sales to Customers", "Sales.OrderAccount", "Customers.'Account Number'"),
    ("Sales to Sales Reps", "Sales.SalesRepKey", "'Sales Reps'.RepKey"),
    ("Sales to Items", "Sales.ItemID", "Items.'Item ID'"),
    ("Sales to Calendar", "Sales.InvoiceDate", "Calendar.Date"),
    ("Sales Reps to Org", "'Sales Reps'.RepKey", "ACT_Org_Hierarchy.RepKey"),
    ("Calls to Calendar", "Calls.CallDate", "Calendar.Date"),
    ("Call Hours to Calendar", "'Call Hours'.CallDate", "Calendar.Date"),
    ("Logins to Login Monthly", "Logins.LoginMonth", "'Login Monthly'.MonthKey"),
]
for name, _, _ in new_rels:
    rels = re.sub(rf"\n*relationship {q(name)}\n(?:[ \t].*\n?)*", "\n", rels)
block = "\n".join(f"relationship {q(name)}\n\tfromColumn: {from_col}\n\ttoColumn: {to_col}\n" for name, from_col, to_col in new_rels)
write(rels_path, rels.rstrip() + "\n\n" + block)

model_path = DEF / "model.tmdl"
model = model_path.read_text(encoding="utf-8").replace("\r\n", "\n")
new_tables = [
    "Sales", "Customers", "Sales Reps", "Items", "Calendar", "Logins", "Login Monthly",
    "Calls", "Call Hours", "Logistics", "Leads", "Employees", "Time Off", "Approvals",
    "Performance Reviews", "MVGO Requests", "Prospecting", "Data Sources", "Report Catalog",
]
for table in new_tables:
    ref = f"ref table {q(table)}"
    if ref not in model:
        model = model.replace("ref cultureInfo en-US", f"{ref}\n\nref cultureInfo en-US")
write(model_path, model)

# Ensure the local JSON tables share one portable data-folder parameter.
expr_path = DEF / "expressions.tmdl"
expressions = expr_path.read_text(encoding="utf-8").replace("\r\n", "\n")
if "expression DataFolder =" not in expressions:
    expressions = expressions.rstrip() + '\n\nexpression DataFolder = "test-data" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]\n'
    write(expr_path, expressions)

print("Suite model updated: 19 suite tables, measures, 8 relationships, Field Label normalization")
