"""Write a stand-in email asset payload, so the image path can be tested without the real file.

The real payload is not on this machine. This file uses the same layout: each asset sits
at the offset and has the length from the manifest in build/act-payload-loader.js.
Each slice starts with a small data URI, so the image code path runs end to end.
The pictures are placeholders, not the real email art.

Usage: python tools/payload_standin.py <output dir>
"""

import json
import re
import sys
from pathlib import Path
from urllib.parse import quote

out_dir = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
src = Path("build/act-payload-loader.js").read_text(encoding="utf-8")
match = re.search(r"const MANIFEST=(\{.*?\});", src, re.DOTALL)
if not match:
    sys.exit("manifest not found in build/act-payload-loader.js")
manifest = json.loads(match.group(1))

# An SVG data URI can be any length: the padding sits in an SVG comment.
def svg_uri(length: int) -> str:
    head = "<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'>" \
        "<rect width='8' height='8' fill='#666'/><!--"
    tail = "--></svg>"
    prefix = "data:image/svg+xml," + quote(head, safe="")
    suffix = quote(tail, safe="")
    pad = length - len(prefix) - len(suffix)
    if pad < 0:
        raise SystemExit(f"asset slice too short for a stand-in image: {length}")
    return prefix + "x" * pad + suffix

size = max(item["offset"] + item["length"] for item in manifest.values())
data = bytearray(b" " * size)
for asset_id, item in manifest.items():
    start, length = item["offset"], item["length"]
    data[start : start + length] = svg_uri(length).encode("ascii")

path = out_dir / "ACT102_Email_Assets.payload.txt"
path.write_bytes(bytes(data))
print(f"{path}: {len(data):,} bytes, {len(manifest)} assets")
for asset_id in ("act-email-asset-01", "act-email-asset-09", "act-email-asset-12"):
    item = manifest[asset_id]
    start = item["offset"]
    print(f"  {asset_id} @ {start}: {data[start:start + 22].decode('ascii')}")
