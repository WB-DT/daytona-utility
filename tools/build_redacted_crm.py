"""Build the redacted Daytona CRM page from its fixed baseline.

The baseline (tools/redacted_crm_baseline.html) is the redacted app page with
empty crm-redesign style and script blocks. The build fills only those two
blocks from tools/redacted_crm.css and tools/redacted_crm.js and writes
release/redacted/REDACTED.html.

The build never reads the live host file or the live host payload. It fails,
and writes nothing, if the result would change any text outside the two
crm-redesign blocks compared with the baseline or with the current
REDACTED.html.

To change the page outside the two blocks later, update the baseline on
purpose and make the same change to the current REDACTED.html (or reset that
file from the new baseline), then run the build again.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "tools" / "redacted_crm_baseline.html"
TARGET = ROOT / "release" / "redacted" / "REDACTED.html"
CSS_FILE = ROOT / "tools" / "redacted_crm.css"
JS_FILE = ROOT / "tools" / "redacted_crm.js"

STYLE_OPEN = '<style id="crm-redesign">'
STYLE_CLOSE = "</style>"
SCRIPT_OPEN = '<script id="crm-redesign-js">'
SCRIPT_CLOSE = "</script>"
STYLE_BLOCK = re.compile(r'<style id="crm-redesign">.*?</style>', re.S)
SCRIPT_BLOCK = re.compile(r'<script id="crm-redesign-js">.*?</script>', re.S)


def show(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def read_text(path: Path, label: str) -> str:
    if not path.is_file():
        raise SystemExit(f"{label} not found: {show(path)}")
    with path.open("r", encoding="utf-8", newline="") as handle:
        text = handle.read()
    if "\r" in text:
        raise SystemExit(f"{label} must use LF line endings: {show(path)}")
    return text


def fill_block(html: str, open_tag: str, close_tag: str, content: str, label: str) -> str:
    count = html.count(open_tag)
    if count != 1:
        raise SystemExit(f"{label} block: expected one {open_tag} tag, found {count}")
    start = html.index(open_tag) + len(open_tag)
    end = html.find(close_tag, start)
    if end < 0:
        raise SystemExit(f"{label} block: {close_tag} tag not found")
    if html[start:end].strip():
        raise SystemExit(f"{label} block: baseline block must be empty")
    return html[:start] + "\n" + content + "\n" + html[end:]


def strip_blocks(html: str, label: str) -> str:
    stripped, style_count = STYLE_BLOCK.subn("", html)
    stripped, script_count = SCRIPT_BLOCK.subn("", stripped)
    if style_count != 1 or script_count != 1:
        raise SystemExit(
            f"{label}: expected one crm-redesign style block and one script block, found {style_count} and {script_count}"
        )
    return stripped


def build_html(baseline: str, css: str, js: str) -> str:
    if "</style" in css.lower():
        raise SystemExit("Redesign CSS contains a closing style tag that would break the inline block.")
    if "</script" in js.lower():
        raise SystemExit("Redesign JS contains a closing script tag that would break the inline block.")
    baseline_outside = strip_blocks(baseline, "Baseline")
    filled = fill_block(baseline, STYLE_OPEN, STYLE_CLOSE, css, "Style")
    filled = fill_block(filled, SCRIPT_OPEN, SCRIPT_CLOSE, js, "Script")
    if strip_blocks(filled, "Built page") != baseline_outside:
        raise SystemExit("Build stopped: text outside the crm-redesign style and script blocks would change from the baseline.")
    return filled


def main() -> None:
    baseline = read_text(BASELINE, "Baseline")
    css = read_text(CSS_FILE, "Redesign CSS")
    js = read_text(JS_FILE, "Redesign JS")
    built = build_html(baseline, css, js)
    built_bytes = built.encode("utf-8")
    if TARGET.exists():
        current = read_text(TARGET, "Current redacted page")
        if strip_blocks(built, "Built page") != strip_blocks(current, "Current redacted page"):
            raise SystemExit(
                "Build stopped: text outside the crm-redesign style and script blocks would change in "
                f"{show(TARGET)}. Update the baseline and the current page on purpose before rebuilding."
            )
        if current == built:
            print(f"Up to date: {show(TARGET)} ({len(built_bytes) / 1024:.1f} KB, LF)")
            return
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    with TARGET.open("w", encoding="utf-8", newline="") as handle:
        handle.write(built)
    print(f"Built {show(TARGET)} from {show(BASELINE)} ({len(built_bytes) / 1024:.1f} KB, LF)")


if __name__ == "__main__":
    main()
