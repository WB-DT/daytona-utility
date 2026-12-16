"""Check the GitHub zip packages against the package manifest and live source.

Each archive must hold the exact package files at the archive root, with no
parent folder, no forbidden files, valid zip checksums, and bytes that match
both the manifest and the live repository copy. Each archive is also extracted
to a temporary folder to check that local HTML and loader dependencies exist.

Usage:
    python tools/check_package_zips.py
    python tools/check_package_zips.py --report test-results/zip-smoke/report.json
    python tools/check_package_zips.py --extract-to C:/Temp/act-zips
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
import tempfile
import time
import zipfile
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parent))
from package_github_apps import FORBIDDEN_NAMES, check_dependencies  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PACKAGES = ROOT / "release" / "packages"
MANIFEST_PATH = PACKAGES / "MANIFEST.json"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def safe_entry(name: str) -> bool:
    if not name or name.endswith("/") or "\\" in name or name.startswith("/"):
        return False
    parts = PurePosixPath(name).parts
    if any(part in ("", ".", "..") for part in parts):
        return False
    if any(part in FORBIDDEN_NAMES for part in parts):
        return False
    return True


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", help="Write a JSON check report to this path.")
    parser.add_argument("--extract-to", help="Extract verified zips under this folder by app name.")
    args = parser.parse_args()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    live_root = ROOT / manifest["live_repo"]
    checks = []
    archives = []
    failures = 0
    temp_root = Path(tempfile.mkdtemp(prefix="act-zip-check-"))
    extract_root = Path(args.extract_to).resolve() if args.extract_to else None
    if extract_root:
        extract_root.mkdir(parents=True, exist_ok=True)

    def check(name: str, passed: bool, detail: str) -> None:
        nonlocal failures
        checks.append({"name": name, "pass": bool(passed), "detail": detail})
        if not passed:
            failures += 1
        print(f"{'PASS' if passed else 'FAIL'}  {name}: {detail}")

    try:
        for pkg in manifest["packages"]:
            name = pkg["name"]
            archive_info = pkg.get("archive") or {}
            rel_archive = archive_info.get("file") or f"release/packages/{name}.zip"
            archive_path = ROOT / rel_archive
            expected = {record["file"]: record for record in pkg["files"]}
            expected_names = sorted(expected)

            meta_ok = archive_path.is_file()
            if meta_ok:
                meta_ok = (
                    archive_path.stat().st_size == archive_info.get("bytes")
                    and sha256(archive_path) == archive_info.get("sha256")
                )
            check(
                f"{name}: archive file and SHA-256 match the manifest",
                meta_ok,
                f"{rel_archive} ({archive_info.get('bytes')} bytes, {archive_info.get('entries')} entries)",
            )
            if not archive_path.is_file():
                continue

            entries = {}
            try:
                with zipfile.ZipFile(archive_path) as archive:
                    bad = archive.testzip()
                    names = archive.namelist()
                    corrupt = bad is None
                    safe = all(safe_entry(entry) for entry in names)
                    unique = len(set(names)) == len(names)
                    exact = sorted(names) == expected_names
                    for rel in names:
                        entries[rel] = archive.read(rel)
            except zipfile.BadZipFile as error:
                corrupt, safe, unique, exact = False, False, False, False
                entries = {}
                names = []
                bad = str(error)
            check(
                f"{name}: zip is valid, safe, unique, and has the exact package files at root",
                corrupt and safe and unique and exact,
                f"{len(names)} entries; first={names[0] if names else 'none'}",
            )

            hashes_ok = set(entries) == set(expected_names)
            mismatches = []
            for rel in expected_names:
                record = expected[rel]
                live_path = live_root / rel
                blob = entries.get(rel)
                if blob is None:
                    hashes_ok = False
                    mismatches.append(f"missing {rel}")
                    continue
                blob_hash = hashlib.sha256(blob).hexdigest()
                live_hash = sha256(live_path) if live_path.is_file() else "missing-live-file"
                if blob_hash != record["sha256"] or len(blob) != record["bytes"] or blob_hash != live_hash:
                    hashes_ok = False
                    mismatches.append(rel)
            check(
                f"{name}: every zip entry matches the manifest and live source",
                hashes_ok,
                f"{len(expected_names)} files match" if hashes_ok else ", ".join(mismatches[:4]),
            )

            dest = temp_root / name
            dest.mkdir(parents=True, exist_ok=True)
            try:
                with zipfile.ZipFile(archive_path) as archive:
                    for rel in archive.namelist():
                        target = dest / rel
                        target.parent.mkdir(parents=True, exist_ok=True)
                        target.write_bytes(archive.read(rel))
                check_dependencies(dest, expected_names)
                dep_ok = True
                dep_detail = "local HTML and loader references resolve inside the zip"
            except BaseException as error:
                dep_ok = False
                dep_detail = str(error)
            check(f"{name}: extracted zip has complete local dependencies", dep_ok, dep_detail)

            if extract_root:
                target_root = extract_root / name
                if target_root.exists():
                    shutil.rmtree(target_root)
                shutil.copytree(dest, target_root)

            archives.append({
                "name": name,
                "archive": rel_archive,
                "bytes": archive_path.stat().st_size,
                "sha256": sha256(archive_path),
                "entries": len(expected_names),
                "files": expected_names,
            })
    finally:
        shutil.rmtree(temp_root, ignore_errors=True)

    passed = sum(1 for item in checks if item["pass"])
    report = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "manifest": "release/packages/MANIFEST.json",
        "checksPassed": passed,
        "checksTotal": len(checks),
        "failures": failures,
        "archives": archives,
        "checks": checks,
    }
    if args.report:
        report_path = ROOT / args.report
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n")
        print(f"report: {args.report}")
    print(f"{passed}/{len(checks)} checks passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
