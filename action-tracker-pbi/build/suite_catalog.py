"""Extract the Garage and Avaya report catalog (pages, fields and measures)."""
from __future__ import annotations

import json
import zipfile

import pandas as pd
from pbixray import PBIXRay

from suite_common import EXTRACT, ROOT, text


def _garage_layout():
    with zipfile.ZipFile(ROOT / "Garage.pbix") as z:
        raw = z.read("Report/Layout").decode("utf-16-le", errors="ignore")
        if not raw.strip().startswith("{"):
            raw = z.read("Report/Layout").decode("utf-8", errors="ignore")
        return json.loads(raw)


def _walk_fields(node, found):
    if isinstance(node, dict):
        for kind in ("Column", "Measure"):
            item = node.get(kind)
            if isinstance(item, dict) and item.get("Property"):
                found.add((kind, text(item["Property"])))
        for value in node.values():
            _walk_fields(value, found)
    elif isinstance(node, list):
        for value in node:
            _walk_fields(value, found)


def extract_catalog() -> list[dict]:
    catalog: list[dict] = []

    try:
        layout = _garage_layout()
        for section in layout.get("sections", []):
            name = text(section.get("displayName") or section.get("name"))
            if name:
                catalog.append({
                    "Source": "Garage", "Report": "Garage.pbix", "Kind": "Page",
                    "Name": name, "Detail": "Live connection report page",
                })
        fields: set[tuple[str, str]] = set()
        for section in layout.get("sections", []):
            for container in section.get("visualContainers", []):
                config = container.get("config")
                if isinstance(config, str):
                    try:
                        config = json.loads(config)
                    except Exception:
                        config = None
                if config:
                    _walk_fields(config, fields)
        for kind, prop in sorted(fields):
            if kind == "Column":
                catalog.append({
                    "Source": "Garage", "Report": "Garage.pbix", "Kind": "Field",
                    "Name": prop, "Detail": "Column referenced by Garage report visuals",
                })
            else:
                catalog.append({
                    "Source": "Garage", "Report": "Garage.pbix", "Kind": "Measure",
                    "Name": prop, "Detail": "Measure referenced by Garage report visuals",
                })
    except Exception:
        pass

    try:
        with zipfile.ZipFile(ROOT / "Avaya Phone Call Details.pbix") as z:
            pages_meta = json.loads(z.read("Report/definition/pages/pages.json").decode("utf-8"))
            for pid in pages_meta.get("pageOrder", []):
                page = json.loads(z.read(f"Report/definition/pages/{pid}/page.json").decode("utf-8"))
                name = text(page.get("displayName"))
                if name:
                    catalog.append({
                        "Source": "Avaya", "Report": "Avaya Phone Call Details.pbix", "Kind": "Page",
                        "Name": name, "Detail": "Call detail report page",
                    })
    except Exception:
        pass

    try:
        measures = PBIXRay(str(ROOT / "Avaya Phone Call Details.pbix")).dax_measures
        records = measures.to_dict("records")
    except Exception:
        try:
            records = pd.read_csv(EXTRACT / "avaya_measures.csv").to_dict("records")
        except Exception:
            records = []
    for row in records:
        name = text(row.get("Name"))
        if not name:
            continue
        detail = f"{text(row.get('TableName'), 'Measures')} / {text(row.get('DisplayFolder'), 'Measures')}"
        catalog.append({
            "Source": "Avaya", "Report": "Avaya Phone Call Details.pbix", "Kind": "Measure",
            "Name": name, "Detail": detail,
        })

    return catalog
