"""Convert a local .pbix into a PBIP project, without the service and without UI clicks.

How (verified 2026-11-18, Desktop 2.159, modeling MCP 1.0.1):
  1. `powerbi-desktop open <pbix>` launches Power BI Desktop (local Analysis Services engine).
  2. Power BI Modeling MCP: ListLocalInstances -> Connect -> ExportToTmdlFolder  => <Name>.SemanticModel/definition (TMDL)
  3. Report: read from the PBIX zip.
       - PBIR inside the PBIX (Report/definition/...)  -> copied (JSON pretty-printed)  => ready for powerbi-report-author
       - legacy  (Report/Layout, UTF-16)                 -> written as PBIR-Legacy report.json
                                                            => open the .pbip in Desktop and Save once to upgrade to PBIR
  4. Writes definition.pbir (byPath), definition.pbism, .platform files and <Name>.pbip, then validates.
  5. Data: copies the PBIX `DataModel` stream (an AS backup, same format as Desktop's cache) to
     <Name>.SemanticModel/.pbi/cache.abf, so the PBIP opens with its data like Desktop's Save as PBIP.

The PBIX itself is never modified. cache.abf is git-ignored (it contains data).

Usage (run from the repo root):
  uv run --no-project python -I .agents/skills/powerbi-factory-ops/scripts/pbix2pbip.py <file.pbix> <out_dir> [--name NAME] [--keep-open]
"""

import argparse
import contextlib
import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
import uuid
import zipfile
from typing import IO, Any

JSON = dict[str, Any]


def sh(*cmd: str) -> str:
    exe = shutil.which(cmd[0]) or cmd[0]
    return subprocess.run(
        [exe, *cmd[1:]],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,  # callers parse stdout; a non-zero exit (e.g. validate failed) is expected
    ).stdout


class Mcp:
    """Minimal stdio JSON-RPC client for @microsoft/powerbi-modeling-mcp."""

    def __init__(self) -> None:
        bun = shutil.which("bun")
        if bun is None:
            raise SystemExit(
                "bun not found on PATH (see .agents/skills/powerbi-factory-ops/references/prerequisites.md)"
            )
        self.p: subprocess.Popen[str] = subprocess.Popen(
            [
                bun,
                "x",
                "@microsoft/powerbi-modeling-mcp@latest",
                "--start",
                "--accept-eula",
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
        )
        # Always set when PIPE is used; the check narrows Optional[IO[str]] for the type checker.
        if self.p.stdin is None or self.p.stdout is None:
            raise RuntimeError("failed to open MCP server pipes")
        self.stdin: IO[str] = self.p.stdin
        self.stdout: IO[str] = self.p.stdout
        self.q: queue.Queue[JSON] = queue.Queue()
        self.n = 0
        threading.Thread(target=self._read, daemon=True).start()
        self._rpc(
            "initialize",
            {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "pbix2pbip", "version": "1"},
            },
        )
        self._send({"jsonrpc": "2.0", "method": "notifications/initialized"})

    def _read(self) -> None:
        for line in self.stdout:
            if line.strip().startswith("{"):
                with contextlib.suppress(
                    json.JSONDecodeError
                ):  # skip non-JSON log lines
                    self.q.put(json.loads(line))

    def _send(self, o: JSON) -> None:
        self.stdin.write(json.dumps(o) + "\n")
        self.stdin.flush()

    def _rpc(self, method: str, params: JSON) -> JSON:
        self.n += 1
        self._send({"jsonrpc": "2.0", "id": self.n, "method": method, "params": params})
        while True:
            m = self.q.get(timeout=600)
            if m.get("id") == self.n:
                if "error" in m:
                    raise RuntimeError(m["error"])
                result: JSON = m["result"]
                return result

    def tool(self, name: str, request: JSON) -> JSON:
        res = self._rpc("tools/call", {"name": name, "arguments": {"request": request}})
        content: list[JSON] = res.get("content", [])
        text = "".join(str(c.get("text", "")) for c in content)
        data: JSON = (
            json.loads(text) if text.strip().startswith("{") else {"message": text}
        )
        if res.get("isError"):
            raise RuntimeError(f"{name}/{request.get('operation')}: {text[:500]}")
        return data

    def close(self) -> None:
        # Broken pipe / already-closed stream when the server exited first: nothing to clean up.
        with contextlib.suppress(OSError, ValueError):
            self.stdin.close()
        with contextlib.suppress(OSError):
            self.p.terminate()


def write(path: str, data: bytes | str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data if isinstance(data, bytes) else data.encode("utf-8"))


def extract_report(pbix: str, rep: str) -> str:
    z = zipfile.ZipFile(pbix)
    names = z.namelist()
    fmt = (
        "PBIR"
        if any(n.startswith("Report/definition/") for n in names)
        else "PBIR-Legacy"
    )
    for n in names:
        if not n.startswith("Report/") or n.endswith("/"):
            continue
        rel = n[len("Report/") :]
        raw = z.read(n)
        if rel == "Layout":  # legacy single-file layout, UTF-16LE in the PBIX
            txt = raw.decode("utf-16-le" if raw[1:2] == b"\x00" else "utf-8")
            layout = json.loads(txt.lstrip("﻿"))
            write(
                os.path.join(rep, "report.json"),
                json.dumps(layout, indent=2, ensure_ascii=False),
            )
        elif n.endswith(
            ".json"
        ):  # PBIX stores minified JSON; pretty-print like Desktop
            parsed = json.loads(raw.decode("utf-8-sig"))
            write(
                os.path.join(rep, *rel.split("/")),
                json.dumps(parsed, indent=2, ensure_ascii=False),
            )
        else:
            write(os.path.join(rep, *rel.split("/")), raw)
    return fmt


def scaffold(out: str, name: str, fmt: str) -> None:
    rep, sm = (
        os.path.join(out, f"{name}.Report"),
        os.path.join(out, f"{name}.SemanticModel"),
    )
    write(
        os.path.join(rep, "definition.pbir"),
        json.dumps(
            {
                "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/"
                + ("2.0.0" if fmt == "PBIR" else "1.0.0")
                + "/schema.json",
                "version": "4.0" if fmt == "PBIR" else "1.0",
                "datasetReference": {"byPath": {"path": f"../{name}.SemanticModel"}},
            },
            indent=2,
        ),
    )
    write(
        os.path.join(sm, "definition.pbism"),
        json.dumps({"version": "4.2", "settings": {}}, indent=2),
    )
    for folder, typ in ((rep, "Report"), (sm, "SemanticModel")):
        write(
            os.path.join(folder, ".platform"),
            json.dumps(
                {
                    "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
                    "metadata": {"type": typ, "displayName": name},
                    "config": {"version": "2.0", "logicalId": str(uuid.uuid4())},
                },
                indent=2,
            ),
        )
    write(
        os.path.join(out, f"{name}.pbip"),
        json.dumps(
            {
                "$schema": "https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json",
                "version": "1.0",
                "artifacts": [{"report": {"path": f"{name}.Report"}}],
                "settings": {"enableAutoRecovery": True},
            },
            indent=2,
        ),
    )


def main() -> None:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("pbix")
    ap.add_argument("out")
    ap.add_argument("--name")
    ap.add_argument("--keep-open", action="store_true")
    a = ap.parse_args()
    pbix = os.path.abspath(a.pbix)
    stem = os.path.splitext(os.path.basename(pbix))[0]
    name = a.name or stem
    out = os.path.abspath(a.out)
    if os.path.exists(os.path.join(out, f"{name}.pbip")):
        sys.exit(f"refusing to overwrite existing {name}.pbip in {out}")

    print(f"[1/4] opening {os.path.basename(pbix)} in Power BI Desktop ...", flush=True)
    sh("powerbi-desktop", "open", pbix, "--timeout", "300")
    mcp = Mcp()
    port: int | None = None
    try:
        # Wait for the local AS instance whose Desktop window title matches the file.
        for _ in range(60):
            listed = mcp.tool(
                "connection_operations", {"operation": "ListLocalInstances"}
            )
            inst: list[JSON] = listed.get("data") or []
            port = next(
                (
                    int(i["port"])
                    for i in inst
                    if str(i.get("parentWindowTitle", "")).startswith(stem)
                ),
                None,
            )
            if port:
                break
            time.sleep(5)
        if not port:
            sys.exit(
                "no local Desktop model found for this file (is it a live-connection/thin report?)"
            )
        print(f"[2/4] exporting model TMDL from localhost:{port} ...", flush=True)
        mcp.tool(
            "connection_operations",
            {
                "operation": "Connect",
                "connectionString": f"data source=localhost:{port}",
            },
        )
        tmdl = os.path.join(out, f"{name}.SemanticModel", "definition").replace(
            "\\", "/"
        )
        mcp.tool(
            "database_operations",
            {"operation": "ExportToTmdlFolder", "tmdlFolderPath": tmdl},
        )
        mcp.tool("connection_operations", {"operation": "Disconnect"})
    finally:
        mcp.close()

    print("[3/4] extracting report and writing PBIP files ...", flush=True)
    fmt = extract_report(pbix, os.path.join(out, f"{name}.Report"))
    scaffold(out, name, fmt)
    # Data: the PBIX "DataModel" stream is the same AS backup (ABF) that Desktop writes to
    # <Name>.SemanticModel/.pbi/cache.abf on Save-as-PBIP -> copy it so the PBIP opens with data.
    with zipfile.ZipFile(pbix) as z:
        has_data = "DataModel" in z.namelist()
        if has_data:
            write(
                os.path.join(out, f"{name}.SemanticModel", ".pbi", "cache.abf"),
                z.read("DataModel"),
            )

    if not a.keep_open:  # close only the Desktop window this script opened
        subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                f"Get-Process PBIDesktop -EA SilentlyContinue | ? {{ $_.MainWindowTitle -like '{stem}*' }} | Stop-Process -Force",
            ],
            check=False,  # best effort: the window may already be closed
        )

    pbip = os.path.join(out, f"{name}.pbip")
    if fmt == "PBIR":
        print("[4/4] validating ...", flush=True)
        v = sh("powerbi-report-author", "validate", pbip)
        res = (
            json.loads(v).get("data", {}).get("result", "unknown")
            if v.strip().startswith("{")
            else v[:300]
        )
        print(json.dumps({"pbip": pbip, "reportFormat": fmt, "validate": res}))
    else:
        print(
            json.dumps(
                {
                    "pbip": pbip,
                    "reportFormat": fmt,
                    "validate": "skipped (PBIR-Legacy)",
                    "next": "Open the .pbip in Power BI Desktop and Save once to upgrade the report to PBIR",
                }
            )
        )
    print(
        "Data: copied PBIX DataModel -> .pbi/cache.abf (opens with data, no refresh needed)."
        if has_data
        else "Note: no DataModel in PBIX (live connection?) -> no data cache."
    )


if __name__ == "__main__":
    main()
