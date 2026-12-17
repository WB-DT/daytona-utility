#!/usr/bin/env python3
"""Read-only check that package zip sizes and SHA-256 hashes in release docs match MANIFEST.json.

Checks:
- README.md package table
- TEST-REPORT-round3.md package lines and table
- test-results/performance-review/FINAL-10-REPORT.md package zip line
- test-results/performance-review/AGENT-BRIEF.md portal package line

No files are written. Exits 1 when any documented size or hash is stale or missing.

Usage:
    python tools/check_package_docs.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "release" / "packages" / "MANIFEST.json"
DOCS = [
    ("README.md", None),
    ("TEST-REPORT-round3.md", None),
    ("test-results/performance-review/FINAL-10-REPORT.md", ["PerformanceReviewPortal"]),
    ("test-results/performance-review/AGENT-BRIEF.md", ["PerformanceReviewPortal"]),
]


def parse_tables(lines: list[str]):
    tables = []
    index = 0
    while index < len(lines):
        stripped = lines[index].strip()
        if stripped.startswith("|") and index + 1 < len(lines):
            delimiter = lines[index + 1].strip()
            if delimiter and "-" in delimiter and set(delimiter) <= set("|-: "):
                header = [cell.strip() for cell in stripped.strip("|").split("|")]
                rows = []
                end = index + 2
                while end < len(lines) and lines[end].strip().startswith("|"):
                    cells = [cell.strip() for cell in lines[end].strip().strip("|").split("|")]
                    rows.append((end + 1, cells))
                    end += 1
                line_numbers = set(range(index + 1, end + 1))
                tables.append((header, rows, line_numbers))
                index = end
                continue
        index += 1
    return tables


def find_column(header: list[str], names: tuple[str, ...]) -> int | None:
    for index, cell in enumerate(header):
        lower = cell.lower()
        if any(name in lower for name in names):
            return index
    return None


def validate_size(raw: str, pkg: dict) -> tuple[bool, str | None]:
    text = raw.strip("` ")
    match = re.fullmatch(r"(\d[\d,]*)(?:\s+bytes)?", text, re.IGNORECASE)
    if not match:
        return False, f"malformed size {raw!r}"
    if int(match.group(1).replace(",", "")) != pkg["bytes"]:
        return False, f"size {text} does not match {pkg['bytes']:,} bytes"
    return True, None


def validate_hash(raw: str, pkg: dict) -> tuple[bool, str | None]:
    text = raw.strip("` ")
    if not re.fullmatch(r"[0-9a-fA-F]{64}", text):
        return False, f"malformed SHA-256 {raw!r}"
    if text.lower() != pkg["sha256"]:
        return False, f"SHA-256 {text[:12]}... does not match manifest"
    return True, None


def main() -> int:
    try:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(f"FAIL  manifest: {error}")
        return 1

    packages = {}
    for item in manifest.get("packages", []):
        archive = item.get("archive") or {}
        archive_file = archive.get("file") or ""
        if not archive_file:
            continue
        packages[item["name"]] = {
            "name": item["name"],
            "basename": Path(archive_file).name,
            "bytes": int(archive["bytes"]),
            "sha256": str(archive["sha256"]).lower(),
        }
    all_names = list(packages)
    by_basename = {info["basename"].lower(): info for info in packages.values()}

    issues: dict[str, dict[str, list[str]]] = {}
    pairs: dict[str, set[str]] = {}
    missing_docs = set()
    checks = []

    def add_issue(doc: str, package: str, message: str) -> None:
        issues.setdefault(doc, {}).setdefault(package, []).append(message)

    zip_pattern = re.compile(
        "|".join(re.escape(info["basename"]) for info in packages.values()),
        re.IGNORECASE,
    )

    for doc_rel, required in DOCS:
        required = required or all_names
        doc_path = ROOT / doc_rel
        if not doc_path.is_file():
            missing_docs.add(doc_rel)
            continue
        lines = doc_path.read_text(encoding="utf-8").splitlines()
        table_lines = set()

        for header, rows, line_numbers in parse_tables(lines):
            zip_col = find_column(header, ("zip archive", "zip"))
            if zip_col is None:
                continue
            size_col = find_column(header, ("size", "bytes"))
            hash_col = find_column(header, ("sha-256", "sha256", "hash"))
            table_lines.update(line_numbers)
            for lineno, cells in rows:
                if zip_col >= len(cells):
                    continue
                zip_cell = cells[zip_col].strip("` ")
                pkg = next(
                    (info for info in packages.values() if info["basename"].lower() in zip_cell.lower()),
                    None,
                )
                if not pkg:
                    continue
                name = pkg["name"]
                size_ok = hash_ok = False
                if size_col is None or size_col >= len(cells):
                    add_issue(doc_rel, name, f"line {lineno}: missing size value")
                else:
                    size_ok, problem = validate_size(cells[size_col], pkg)
                    if problem:
                        add_issue(doc_rel, name, f"line {lineno}: {problem}")
                if hash_col is None or hash_col >= len(cells):
                    add_issue(doc_rel, name, f"line {lineno}: missing SHA-256 value")
                else:
                    hash_ok, problem = validate_hash(cells[hash_col], pkg)
                    if problem:
                        add_issue(doc_rel, name, f"line {lineno}: {problem}")
                if size_ok and hash_ok:
                    pairs.setdefault(doc_rel, set()).add(name)

        for lineno, line in enumerate(lines, 1):
            if lineno in table_lines:
                continue
            matches = list(zip_pattern.finditer(line))
            for index, match in enumerate(matches):
                pkg = by_basename[match.group(0).lower()]
                name = pkg["name"]
                end = matches[index + 1].start() if index + 1 < len(matches) else len(line)
                segment = line[match.end() : end]
                size_ok = hash_ok = False
                for token in re.findall(r"(\d[\d,]*)\s+bytes\b", segment, re.IGNORECASE):
                    size_ok, problem = validate_size(token, pkg)
                    if problem:
                        add_issue(doc_rel, name, f"line {lineno}: {problem}")
                hash_values = re.findall(
                    r"SHA-?256\b[^0-9a-fA-F]{0,20}([0-9a-fA-F]{64})",
                    segment,
                    re.IGNORECASE,
                )
                if re.search(r"SHA-?256", segment, re.IGNORECASE) and not hash_values:
                    add_issue(doc_rel, name, f"line {lineno}: SHA-256 value is missing or malformed")
                for token in hash_values:
                    hash_ok, problem = validate_hash(token, pkg)
                    if problem:
                        add_issue(doc_rel, name, f"line {lineno}: {problem}")
                if size_ok and hash_ok:
                    pairs.setdefault(doc_rel, set()).add(name)

    for doc_rel, required in DOCS:
        required = required or all_names
        if doc_rel in missing_docs:
            checks.append((f"{doc_rel}: package documentation check", False, "file is missing"))
            continue
        for name in required:
            pkg = packages[name]
            problems = list(dict.fromkeys(issues.get(doc_rel, {}).get(name, [])))
            if name not in pairs.get(doc_rel, set()):
                problems.append("no matching size and SHA-256 entry found")
            ok = not problems
            detail = (
                f"{pkg['bytes']:,} bytes, SHA-256 {pkg['sha256'][:12]}..."
                if ok
                else "; ".join(problems)
            )
            checks.append(
                (f"{doc_rel}: {pkg['basename']} size and SHA-256 match MANIFEST.json", ok, detail)
            )
        for name, problems in issues.get(doc_rel, {}).items():
            if name in required or name not in packages or not problems:
                continue
            checks.append(
                (
                    f"{doc_rel}: {packages[name]['basename']} stale size or SHA-256",
                    False,
                    "; ".join(dict.fromkeys(problems)),
                )
            )

    failed = 0
    for label, ok, detail in checks:
        print(f"{'PASS' if ok else 'FAIL'}  {label}: {detail}")
        if not ok:
            failed += 1
    print(f"\n{len(checks) - failed} of {len(checks)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
