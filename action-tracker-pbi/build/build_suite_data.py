"""Build local test data for the ACT Reporting Suite (PBIP + HTML app).

This script only orchestrates the stages:
- suite_extract.py extracts source tables and dimensions.
- suite_catalog.py extracts the Garage and Avaya report catalog.
- suite_aggregate.py builds single-pass aggregates and the HTML app payload.
- suite_common.py holds shared paths, helpers and sanity checks.
"""
from __future__ import annotations

import json

from suite_aggregate import build_html_data
from suite_common import DATA, EXTRACT, HTML_OUT, dump, dump_pretty
from suite_extract import extract_all


def write_raw_outputs(extracted: dict) -> None:
    sales = extracted["sales"]
    logins = extracted["logins"]
    hub = extracted["hub"]
    excel = extracted["excel"]
    payloads = {
        "sales.json": sales["sales_rows"],
        "customers.json": sales["customers"],
        "sales_reps.json": sales["sales_reps"],
        "items.json": sales["items"],
        "calendar.json": sales["calendar"],
        "logins.json": logins["logins_2026"],
        "login_monthly.json": logins["login_monthly"],
        "calls.json": hub["calls_rows"],
        "call_hours.json": hub["call_hours"],
        "logistics.json": hub["logistics_rows"],
        "leads.json": hub["leads_rows"],
        "employees.json": hub["employees"],
        "time_off.json": excel["timeoff_rows"],
        "approvals.json": excel["approvals"],
        "performance_reviews.json": excel["reviews"],
        "mvgo_requests.json": excel["mvgo_rows"],
        "prospecting.json": excel["pros_rows"],
        "data_sources.json": extracted["sources"],
        "report_catalog.json": extracted["catalog"],
    }
    for name, payload in payloads.items():
        dump(DATA / name, payload)


def main() -> None:
    extracted = extract_all()
    write_raw_outputs(extracted)
    html_data, summary = build_html_data(extracted)
    dump(HTML_OUT, html_data)
    summary["htmlBytes"] = HTML_OUT.stat().st_size
    dump_pretty(EXTRACT / "suite-data-summary.json", summary)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
