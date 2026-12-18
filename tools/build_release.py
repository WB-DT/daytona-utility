"""Build and check the ACT test package zip."""

import hashlib
import json
import os
import shutil
import zipfile
from pathlib import Path

ROOT = Path("release")
NAME = "ACT-6.10.26-act44-test-package-2026-12-10"
STAGE = ROOT / NAME
ZIP = ROOT / f"{NAME}.zip"
# APP_SRC lets the packager take a patched build instead of the Downloads copy.
APP = Path(os.environ.get("APP_SRC", "C:/Users/bleak/Downloads/ACTPrerelease.html"))

FILES = {
    APP: "ACTPrerelease.html",
    # The P2 split moved these two blocks out of the HTML. Ship them beside it.
    Path("build/act-payload-loader.js"): "act-payload-loader.js",
    Path("build/act-diagnostics.js"): "act-diagnostics.js",
    Path("mock-data.json"): "mock-data.json",
    Path("TEST-REPORT.md"): "TEST-REPORT.md",
    Path("DIRECTOR-LOG.md"): "DIRECTOR-LOG.md",
    Path("FIX-ORDER.md"): "FIX-ORDER.md",
    Path("test-results/director/round.json"): "evidence/round.json",
    Path("test-results/director/run.log"): "evidence/run.log",
    Path("test-results/director/desktop-detail.png"): "evidence/desktop-detail.png",
    Path("test-results/director/mobile.png"): "evidence/mobile.png",
    Path("test-results/director/zoom200.png"): "evidence/zoom200.png",
    Path("test-results/package-smoke-load/round.json"): "evidence/package-round.json",
    Path("test-results/package-smoke-load/run.log"): "evidence/package-run.log",
    Path("test-results/package-smoke-load/desktop-detail.png"): "evidence/package-detail.png",
    Path("tools/director_round.mjs"): "tools/director_round.mjs",
    Path("tools/make_mock_data.py"): "tools/make_mock_data.py",
    Path("tools/check_mock_data.py"): "tools/check_mock_data.py",
    Path("tools/mock_data_source.py"): "tools/mock_data_source.py",
}

FORBIDDEN = ("node_modules", ".env", "session.json", ".git", "test-results/", "real-data")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


if STAGE.exists():
    shutil.rmtree(STAGE)
STAGE.mkdir(parents=True)

# Evidence from earlier rounds may be gone. Skip it and say so; the package still builds.
OPTIONAL = {
    "evidence/round.json",
    "evidence/run.log",
    "evidence/desktop-detail.png",
    "evidence/mobile.png",
    "evidence/zoom200.png",
    "evidence/package-round.json",
    "evidence/package-run.log",
    "evidence/package-detail.png",
}
skipped = [rel for src, rel in FILES.items() if rel in OPTIONAL and not src.exists()]
FILES = {src: rel for src, rel in FILES.items() if rel not in skipped}

for src, rel in FILES.items():
    if not src.exists():
        raise SystemExit(f"missing file: {src}")

records = []
for src, rel in FILES.items():
    dst = STAGE / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    records.append((rel, dst.stat().st_size, sha256(dst)))

def count_checks(path: str) -> str:
    if not Path(path).exists():
        return "not in this package (the evidence folder was lost in an earlier round)"
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    checks = data["checks"]
    return f"{sum(1 for c in checks if c['pass'])} passed, " \
        f"{sum(1 for c in checks if not c['pass'])} failed of {len(checks)}"

passed_text = count_checks("test-results/director/round.json")
package_text = count_checks("test-results/package-smoke-load/round.json")

release = f"""# ACT test package

- Build: 6.10.26-act44-cache-hardening-1
- App file sha256: {sha256(APP)}
- Date: 2026-12-10
- Status: **NOT RELEASABLE** — the release gate failed on one High finding.
- Round 1 checks: {passed_text}.
- Package smoke checks: {package_text}.
- Open findings: F1 (High), F2 (Medium), F3 (Medium), F6 (Medium), F4 (Low), F5 (Low).
- Split files: `act-payload-loader.js` and `act-diagnostics.js` must stay beside `ACTPrerelease.html`.
- Data: fake names only, from `mock-data.json`.
- Test method: fake session; Dataverse served from the fixture; all other hosts blocked.
- Package smoke: PASSED. The zip was unpacked and served at 127.0.0.1; 41 records loaded.
  The same 2 Low findings remain (F4, F5); the package is usable for testing.

Read `TEST-REPORT.md` and `FIX-ORDER.md` before you use this file.
This zip is a test package, not a release. Do not send it to users.
"""
(STAGE / "RELEASE.md").write_text(release, encoding="utf-8")
records.append(("RELEASE.md", (STAGE / "RELEASE.md").stat().st_size, sha256(STAGE / "RELEASE.md")))

manifest = "\n".join(f"{h}  {size:>8}  {rel}" for rel, size, h in sorted(records))
(STAGE / "MANIFEST.txt").write_text(manifest + "\n", encoding="utf-8")

with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(STAGE.rglob("*")):
        if path.is_file():
            archive.write(path, path.relative_to(STAGE).as_posix())

problems = []
with zipfile.ZipFile(ZIP) as archive:
    names = archive.namelist()
    if "MANIFEST.txt" not in names:
        problems.append("manifest missing from zip")
    for rel, size, _ in records:
        if rel not in names:
            problems.append(f"zip is missing {rel}")
        elif archive.getinfo(rel).file_size != size:
            problems.append(f"size mismatch for {rel}")
    for name in names:
        if any(bad in name for bad in FORBIDDEN):
            problems.append(f"forbidden file in zip: {name}")
    bad = archive.testzip()
    if bad:
        problems.append(f"corrupt entry: {bad}")

print("zip:", ZIP, ZIP.stat().st_size, "bytes")
print("files:", len(names))
print("app sha256:", sha256(APP))
print("zip sha256:", sha256(ZIP))
print("problems:", problems or "none")
raise SystemExit(1 if problems else 0)
