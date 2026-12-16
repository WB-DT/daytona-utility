#!/usr/bin/env python3
"""Cross-check the browser fixture with pablospe/docx-editor (MIT).

This is a development check, not a runtime dependency of the page:
    python -m pip install "docx-editor[create]"
    python tools/docx_crosscheck.py

It writes tests/fixtures/generated.docx with python-docx (a full Word package,
not the hand-written fixture), opens both files with docx-editor, and records
what that library reads. The browser test reads the same files in the page.
"""
import json
from pathlib import Path

from docx import Document as NewDocument
from docx_editor import Document

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "tests" / "fixtures"
SAMPLE = FIXTURES / "sample.docx"
GENERATED = FIXTURES / "generated.docx"
OUT = ROOT / "test-results" / "docx-crosscheck.json"


def build_generated():
    doc = NewDocument()
    doc.add_heading("Quarterly report", level=1)
    paragraph = doc.add_paragraph("The north region ")
    bold = paragraph.add_run("grew")
    bold.bold = True
    paragraph.add_run(" by 12%.")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Region"
    table.cell(0, 1).text = "Share"
    table.cell(1, 0).text = "North"
    table.cell(1, 1).text = "12%"
    doc.add_paragraph("Prepared by the sales team.")
    doc.save(GENERATED)


def read_with_upstream(path):
    with Document.open(str(path), author="Crosscheck") as opened:
        paragraphs = [str(item) for item in opened.list_paragraphs(limit=None)]
        visible = opened.get_visible_text()
        revisions = opened.list_revisions()
        return {
            "paragraphs": len(paragraphs),
            "revision_count": len(revisions),
            "visible": visible,
            "refs": paragraphs,
        }


def main():
    if not SAMPLE.exists():
        raise SystemExit("sample.docx is missing; run tools/make_docx_fixture.py")
    build_generated()

    sample = read_with_upstream(SAMPLE)
    generated = read_with_upstream(GENERATED)

    checks = {
        "sample_has_visible_text": "The quick brown fox" in sample["visible"],
        "sample_hides_deleted_text": "rejected" not in sample["visible"],
        "sample_has_three_revisions": sample["revision_count"] == 3,
        "sample_has_comment_paragraph": "The committee said the fox was quick." in sample["visible"],
        "generated_has_heading": "Quarterly report" in generated["visible"],
        "generated_has_paragraph": "The north region grew by 12%." in generated["visible"],
        "generated_has_table": "North" in generated["visible"] and "12%" in generated["visible"],
    }
    result = {
        "upstream": "pablospe/docx-editor 0.9.0",
        "sample": {
            "paragraphs": sample["paragraphs"],
            "revisions": sample["revision_count"],
            "visible": sample["visible"],
            "refs": sample["refs"],
        },
        "generated": {
            "paragraphs": generated["paragraphs"],
            "revisions": generated["revision_count"],
            "visible": generated["visible"],
            "refs": generated["refs"],
        },
        "checks": checks,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    failed = [name for name, ok in checks.items() if not ok]
    if failed:
        raise SystemExit("cross-check failed: " + ", ".join(failed))


if __name__ == "__main__":
    main()
