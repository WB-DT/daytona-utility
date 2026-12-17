"""Shared helpers and paths for the Reporting Suite data build."""
from __future__ import annotations

import json
import math
from datetime import datetime
from pathlib import Path

import openpyxl
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent.parent
PBI = ROOT / "action-tracker-pbi"
DATA = PBI / "test-data"
HTML_OUT = ROOT / "release" / "reporting-suite" / "test-data.json"
EXTRACT = ROOT / "test-results" / "pbi-suite" / "extract"
HTML_OUT.parent.mkdir(parents=True, exist_ok=True)
EXTRACT.mkdir(parents=True, exist_ok=True)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def clean(value):
    if value is None:
        return None
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    if value is pd.NaT:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def text(value, default=""):
    value = clean(value)
    if value is None:
        return default
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    s = str(value).strip()
    if s.lower() in {"<na>", "nan", "none", "nat", "null"}:
        return default
    return s


def num(value, default=0.0):
    try:
        if value is None or (isinstance(value, float) and math.isnan(value)):
            return default
        return float(value)
    except Exception:
        return default


def iso(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%Y-%m-%dT%H:%M:%S")
    return str(value)


def day(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%Y-%m-%d")
    return str(value)[:10]


def month_key(value):
    d = day(value)
    return d[:7] if d else None


def hhmm(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.strftime("%H:%M")
    return str(value)[:5]


def rep_key(value) -> str:
    return text(value).strip().lower()


def dump(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def dump_pretty(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_sheet(file_name: str, sheet: str, limit: int | None = None):
    wb = openpyxl.load_workbook(ROOT / file_name, read_only=True, data_only=True)
    ws = wb[sheet]
    it = ws.iter_rows(values_only=True)
    headers = [str(h) if h is not None else "" for h in next(it)]
    rows = []
    for i, row in enumerate(it):
        if limit is not None and i >= limit:
            break
        rows.append({headers[j]: (row[j] if j < len(row) else None) for j in range(len(headers))})
    wb.close()
    return rows
