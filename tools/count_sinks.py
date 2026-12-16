"""Count DOM sinks in each build of ACT, so a quoted number has a file behind it.

Prints the size and hash of each file, then the counts by kind:
- token: every occurrence of the word innerHTML
- read/write: `.innerHTML` with a dot (property access)
- assign: `innerHTML =` or `innerHTML +=` (a real write)
- insert: `insertAdjacentHTML(`
"""

import hashlib
import re
from pathlib import Path

FILES = [
    "test-results/proof/live.html",
    "release/ACT-6.10.26-act44-test-package-2026-12-10/ACTPrerelease.html",
    "build/ACTPrerelease.html",
]

PATTERNS = {
    "token": re.compile(r"innerHTML"),
    "read/write": re.compile(r"\.innerHTML"),
    "assign": re.compile(r"innerHTML\s*\+?=(?!=)"),
    "insert": re.compile(r"insertAdjacentHTML\s*\("),
}

for name in FILES:
    path = Path(name)
    if not path.exists():
        print(f"{name}: MISSING")
        continue
    text = path.read_text(encoding="utf-8", errors="replace")
    size = path.stat().st_size
    sha = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    counts = {k: len(p.findall(text)) for k, p in PATTERNS.items()}
    print(f"\n{name}")
    print(f"  bytes={size} sha256={sha} lines={text.count(chr(10)) + 1}")
    print("  " + "  ".join(f"{k}={v}" for k, v in counts.items()))
