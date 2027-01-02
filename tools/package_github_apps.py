"""Package each app into a GitHub-upload folder using existing live file names.

Each package folder holds only runtime files whose names match the files already
in the live repository root. Each app also gets a zip archive beside its folder
with the same files at the archive root, so unzipping it at the repository root
overwrites the originals. A manifest with folder and zip hashes is written beside
the package folders, not inside them.

Usage:
    python tools/package_github_apps.py
    python tools/package_github_apps.py PerformanceReviewPortal
"""

from __future__ import annotations

import hashlib
import json
import posixpath
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIVE_REPO = ROOT / "release" / "daytona-utility-main"
PACKAGES = ROOT / "release" / "packages"

# Registry: add each signed-off app here. Each path is relative to the live
# repository copy; each destination keeps the exact existing file name.
APPS = {
    "PerformanceReviewPortal": {
        "description": "Performance Review Portal and Reporting workspace (root index.html, companion bundles, fictional demo review assets, and PerformanceReviewReporting.html)",
        "files": [
            "index.html",
            "PerformanceReviewPortal.html",
            "PerformanceReviewReporting.html",
            "performance-review-portal.v524.css",
            "performance-review-template.v524.js",
            "performance-review-core.v524.js",
            "performance-review-components.v524.js",
            "performance-review-v525.js",
            "demo-review-october-2026-review.html",
            "demo-review-october-2026-review-final.docx",
            "demo-review-october-2026.json",
            "demo-review-jordan-avery-september-2026-prior.pdf",
        ],
    },
    "BevLytiqSalesHub": {
        "description": "BevLytiq Sales Hub single-file app with Dataverse connection (deal rows, employee roster scope, CRM sync list)",
        "files": [
            "BevLytiq_Sales_Hub.html",
        ],
    },
    "ACTPrerelease": {
        "description": "ACT Prerelease (root app with inline payload loader, plus the email asset payload it fetches)",
        "files": [
            "ACTPrerelease.html",
            "ACT101_Email_Assets.payload.txt",
        ],
    },
    "ManagersConsole": {
        "description": "ACT Manager Console (root page, styles, modules, and supporting report/admin modules)",
        "files": [
            "Managers Console.html",
            "assets/css/tokens.css",
            "assets/css/shell.css",
            "assets/css/accounts.css",
            "assets/css/activity.css",
            "assets/css/notifications.css",
            "assets/js/app.js",
            "assets/js/config.js",
            "assets/js/auth-service.js",
            "assets/js/dataverse-service.js",
            "assets/js/account-service.js",
            "assets/js/notification-service.js",
            "assets/js/issue-service.js",
            "assets/js/roster-service.js",
            "assets/js/store.js",
            "assets/js/ui.js",
            "modules/reporting.js",
            "modules/administration.js",
            "modules/exports.js",
        ],
    },
}

FORBIDDEN_NAMES = {".env", "session.json", "node_modules", ".git"}
LINK_RE = re.compile(
    r'<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["\']([^"\']+)["\']',
    re.IGNORECASE,
)
JS_ROOT_ASSET_RE = re.compile(r"""['"]/([^'"]+\.(?:docx|html|json))['"]""", re.IGNORECASE)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def local_refs(html_text: str) -> list[str]:
    refs = []
    for raw in LINK_RE.findall(html_text):
        value = raw.strip()
        if not value or value.startswith(("http://", "https://", "//", "data:", "#", "mailto:", "javascript:")):
            continue
        clean = value.split("#", 1)[0].split("?", 1)[0]
        if clean.startswith("./"):
            clean = clean[2:]
        clean = clean.lstrip("/")
        if clean:
            refs.append(clean)
    return refs


def check_dependencies(root: Path, files: list[str]) -> None:
    file_set = set(files)
    errors = []
    for rel in files:
        path = root / rel
        if rel.lower().endswith((".html", ".htm")):
            text = path.read_text(encoding="utf-8", errors="ignore")
            for ref in local_refs(text):
                normalized = posixpath.normpath(ref)
                if normalized not in file_set:
                    errors.append(f"{rel} loads {ref!r}, which is not in this package")
        elif rel.lower().endswith(".js") and "loader" in Path(rel).name.lower():
            text = path.read_text(encoding="utf-8", errors="ignore")
            for ref in JS_ROOT_ASSET_RE.findall(text):
                normalized = posixpath.normpath(ref)
                if normalized not in file_set:
                    errors.append(f"{rel} loads {ref!r}, which is not in this package")
    if errors:
        raise SystemExit("dependency check failed:\n  " + "\n  ".join(errors))


ZIP_DATE = (2026, 12, 15, 0, 0, 0)


def write_archive(name: str, files: list[str], source_root: Path) -> dict:
    """Write a deterministic zip with files at the archive root and verify it."""
    archive_path = PACKAGES / f"{name}.zip"
    temp_path = PACKAGES / f".{name}.zip.tmp"
    if temp_path.exists():
        temp_path.unlink()
    ordered = sorted(files)
    with zipfile.ZipFile(temp_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for rel in ordered:
            info = zipfile.ZipInfo(rel, date_time=ZIP_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, (source_root / rel).read_bytes())
    try:
        with zipfile.ZipFile(temp_path) as archive:
            bad = archive.testzip()
            if bad is not None:
                raise SystemExit(f"{name}: corrupt zip entry: {bad}")
            names = archive.namelist()
            if names != ordered:
                raise SystemExit(f"{name}: zip entries do not match the package file list")
            for rel in ordered:
                entry_hash = hashlib.sha256(archive.read(rel)).hexdigest()
                if entry_hash != sha256(source_root / rel):
                    raise SystemExit(f"{name}: zip content mismatch: {rel}")
    except BaseException:
        if temp_path.exists():
            temp_path.unlink()
        raise
    temp_path.replace(archive_path)
    return {
        "file": f"release/packages/{name}.zip",
        "bytes": archive_path.stat().st_size,
        "sha256": sha256(archive_path),
        "entries": len(ordered),
    }


def package_app(name: str) -> dict:
    spec = APPS[name]
    files = list(dict.fromkeys(spec["files"]))
    source_root = LIVE_REPO
    dest_root = PACKAGES / name
    missing = [rel for rel in files if not (source_root / rel).is_file()]
    if missing:
        raise SystemExit(f"{name}: missing source files: {', '.join(missing)}")
    for rel in files:
        if any(part in FORBIDDEN_NAMES for part in Path(rel).parts):
            raise SystemExit(f"forbidden file in package: {rel}")
    check_dependencies(source_root, files)

    PACKAGES.mkdir(parents=True, exist_ok=True)
    staging = PACKAGES / f".{name}.staging"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    try:
        for rel in files:
            src = source_root / rel
            dest = staging / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            if sha256(src) != sha256(dest):
                raise SystemExit(f"copy mismatch: {rel}")
        check_dependencies(staging, files)
        records = [
            {
                "file": rel,
                "bytes": (staging / rel).stat().st_size,
                "sha256": sha256(staging / rel),
            }
            for rel in files
        ]
    except BaseException:
        shutil.rmtree(staging, ignore_errors=True)
        raise

    if dest_root.exists():
        shutil.rmtree(dest_root)
    staging.rename(dest_root)
    archive = write_archive(name, files, dest_root)

    return {
        "name": name,
        "folder": f"release/packages/{name}/",
        "description": spec["description"],
        "upload_target": "repository root (overwrites files with the same names)",
        "files": records,
        "archive": archive,
    }


def main() -> None:
    requested = sys.argv[1:] or sorted(APPS)
    unknown = [name for name in requested if name not in APPS]
    if unknown:
        raise SystemExit(f"unknown app package: {', '.join(unknown)}")

    PACKAGES.mkdir(parents=True, exist_ok=True)
    summary = []
    for name in requested:
        entry = package_app(name)
        summary.append(entry)
        print(f"{entry['folder']} ({len(entry['files'])} files)")

    manifest_path = PACKAGES / "MANIFEST.json"
    existing = []
    if manifest_path.exists():
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8")).get("packages", [])
        except (json.JSONDecodeError, OSError):
            existing = []
    by_name = {item["name"]: item for item in existing}
    for item in summary:
        by_name[item["name"]] = item
    merged = [by_name[name] for name in sorted(by_name)]
    manifest_path.write_text(
        json.dumps({"live_repo": "release/daytona-utility-main", "packages": merged}, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    lines = [
        "# GitHub upload packages",
        "",
        "Each folder holds only runtime files whose names match the live repository root.",
        "Each app also has a zip archive beside its folder. Unzip one archive at the repository root; its files match the existing paths and replace the originals.",
        "The manifest and hashes stay outside the app folders and zips, so they do not add extra files to the repository.",
        "",
    ]
    for item in merged:
        lines.append(f"## {item['name']}")
        lines.append("")
        lines.append(item["description"])
        lines.append("")
        lines.append(f"Folder: `{item['folder']}`")
        lines.append("")
        if item.get("archive"):
            archive = item["archive"]
            lines.append(f"Zip archive: `{archive['file']}` ({archive['bytes']:,} bytes, SHA-256 `{archive['sha256']}`)")
            lines.append("")
        lines.append("| File | Bytes | SHA-256 |")
        lines.append("|---|---:|---|")
        for record in item["files"]:
            lines.append(f"| `{record['file']}` | {record['bytes']:,} | `{record['sha256']}` |")
        lines.append("")
    (PACKAGES / "MANIFEST.md").write_text("\n".join(lines), encoding="utf-8", newline="\n")
    print(f"manifest: {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
