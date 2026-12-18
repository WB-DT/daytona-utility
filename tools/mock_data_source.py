"""Find and parse the DT_Act_FCTBL table export used by the mock-data tools."""

import os
import re
from pathlib import Path

REQUIRED_COLUMNS = {
    "cr714_action",
    "cr714_accountnumber",
    "cr714_companyname",
    "cr714_contactname",
    "cr714_d365accountname",
    "cr714_notetext",
    "cr714_primaryemail",
    "cr714_sourcetable",
}
SEPARATOR_CHARS = set("|-: ")


def table_lines(text: str) -> list[str]:
    """Return the markdown table lines in the export."""
    return [line for line in text.splitlines() if line.lstrip("\ufeff").strip().startswith("|")]


def cells(line: str) -> list[str]:
    """Split one markdown table row into unescaped cell values."""
    parts = re.split(r"(?<!\\)\|", line.strip())
    return [part.strip().replace("\\|", "|") for part in parts[1:-1]]


def is_separator(line: str) -> bool:
    """Return True for a markdown table separator row."""
    return set(line.strip()) <= SEPARATOR_CHARS


def table_rows(text: str) -> tuple[list[str], list[list[str]]]:
    """Return the header and data rows of the first markdown table."""
    lines = table_lines(text)
    if not lines:
        return [], []
    header = cells(lines[0])
    rows = [cells(line) for line in lines[1:] if not is_separator(line)]
    return header, rows


def candidate_files() -> list[Path]:
    """Return MOCK_SOURCE or the newest .txt files under .cloud-attachments."""
    override = os.environ.get("MOCK_SOURCE", "").strip()
    if override:
        return [Path(override)]
    folder = Path(".cloud-attachments")
    if not folder.is_dir():
        return []

    def mtime(path: Path) -> float:
        try:
            return path.stat().st_mtime
        except OSError:
            return 0.0

    return sorted(folder.glob("*.txt"), key=mtime, reverse=True)


def find_export() -> str:
    """Return the export text for the newest valid table, or exit with a clear message."""
    candidates = candidate_files()
    for path in candidates:
        if not path.is_file():
            continue
        try:
            text = path.read_text(encoding="utf-8-sig", errors="replace")
        except OSError:
            continue
        lines = table_lines(text)
        if lines and REQUIRED_COLUMNS <= set(cells(lines[0])):
            return text
    tried = ", ".join(str(path) for path in candidates) if candidates else "none"
    if os.environ.get("MOCK_SOURCE", "").strip():
        message = f"MOCK_SOURCE is not a DT_Act_FCTBL export: {os.environ['MOCK_SOURCE'].strip()}"
    else:
        message = (
            "DT_Act_FCTBL export not found. Set MOCK_SOURCE to the export file, "
            "or add it under .cloud-attachments/."
        )
    raise SystemExit(f"{message} Checked: {tried}")
