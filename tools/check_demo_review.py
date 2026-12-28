"""Check that the Performance Review demo assets are fictional and complete."""
from pathlib import Path
import json
import re
import sys

from docx import Document
from docx.enum.section import WD_ORIENT

ROOT = Path(__file__).resolve().parent.parent / "release" / "daytona-utility-main"
DATA = json.loads((ROOT / "demo-review-october-2026.json").read_text(encoding="utf-8"))
HTML = (ROOT / "demo-review-october-2026-review.html").read_text(encoding="utf-8")
DOCX = ROOT / "demo-review-october-2026-review-final.docx"


def table_rows(html, table_id):
    match = re.search(rf'id="{table_id}".*?</table>', html, re.S)
    return len(re.findall(r"<tr", match.group(0))) - 1 if match else -1


doc = Document(DOCX)
docx_text = "\n".join(p.text for p in doc.paragraphs) + "\n" + "\n".join(
    cell.text for table in doc.tables for row in table.rows for cell in row.cells
)
footer_text = "\n".join(p.text for section in doc.sections for p in section.footer.paragraphs)
report_tables = [table for table in doc.tables if len(table.columns) == 9 and len(table.rows) == 21]
kpi_tables = [table for table in doc.tables if len(table.columns) == 9 and len(table.rows) == 3]
login = DATA["reports"]["login"]
avaya = DATA["reports"]["avaya"]
employee = DATA["employee"]

checks = {
    "json_fake_identity": (
        employee["name"] == "Jordan Avery"
        and employee["department"] == "Demo Sales Team"
        and employee["manager"] == "Morgan Patel"
        and employee["seniorManager"] == "Casey Nguyen"
        and employee["reviewer"] == "Alex Rivera"
    ),
    "json_fake_wording": all(
        marker in DATA["expectations"] + DATA["subject"] + DATA["statement"] + DATA["employeeVoice"]
        for marker in ("Fictional demo data only", "FICTIONAL DATA", "fictional demo", "fictional employee")
    ),
    "json_report_counts": len(login) == 20 and len(avaya) == 20,
    "json_report_agents": all(row["agent"] == "Avery, Jordan" for row in login + avaya)
    and all(row["reportsTo"] == "Taylor Brooks" for row in login),
    "html_markers": all(
        marker in HTML
        for marker in ("Sample Company", "Jordan Avery", "Fictional demo data only", "Supporting sample reports", "Fictional demo record")
    ),
    "html_structure": len(re.findall(r'class="sheet"', HTML)) == 2
    and table_rows(HTML, "login-report-table") == 20
    and table_rows(HTML, "avaya-report-table") == 20,
    "docx_markers": all(
        marker in docx_text
        for marker in ("SAMPLE COMPANY", "Jordan Avery", "Fictional demo data only", "Supporting sample reports")
    ),
    "docx_footer": "Jordan Avery" in footer_text and "Fictional demo record" in footer_text,
    "docx_structure": (
        len(doc.sections) == 2
        and doc.sections[-1].orientation == WD_ORIENT.LANDSCAPE
        and len(report_tables) == 2
        and all(len(table.rows) == 21 for table in report_tables)
        and len(kpi_tables) == 1
        and len(kpi_tables[0].rows) == 3
    ),
    "no_old_brand_or_supplied_copy": all(
        token not in (HTML + docx_text + footer_text)
        for token in ("WB Mason", "WB MASON", "supplied copy", "supplied DOCX", "Confidential performance record")
    ),
}
failed = [name for name, ok in checks.items() if not ok]
print(json.dumps({"checks": checks, "failed": failed}, indent=2))
sys.exit(1 if failed else 0)
