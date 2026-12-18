#!/usr/bin/env python3
"""Convert a captured guide video and finish the detailed deck, preview, and mirror.

Run tools/guide_deck.mjs first. This script converts demo.webm to demo.mp4,
builds the detailed PPTX and preview.html, then copies the detailed deck to
the short guide deck name.

Usage:
  python tools/finish_guide.py [guide/steps.json] [--out DECK] [--mirror DECK] [--skip-video]

Defaults:
  ACT:     guide/ACT-detailed-guide.pptx and guide/act-guide.pptx
  Manager: guide/manager/manager-detailed-guide.pptx and guide/manager/manager-guide.pptx
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def find_ffmpeg() -> str:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        exe = shutil.which("ffmpeg")
        if exe:
            return exe
        sys.exit("ffmpeg not found. Run: python -m pip install imageio-ffmpeg")


def convert_video(webm: Path, mp4: Path) -> None:
    if not webm.exists():
        print(f"No WebM video at {webm}; skipped MP4 conversion.")
        return
    mp4.parent.mkdir(parents=True, exist_ok=True)
    command = [
        find_ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(webm),
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "26",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(mp4),
    ]
    try:
        subprocess.run(command, check=True)
    except subprocess.CalledProcessError as error:
        sys.exit(f"MP4 conversion failed ({error.returncode}).")
    if not mp4.exists() or mp4.stat().st_size == 0:
        sys.exit(f"MP4 conversion did not create {mp4}")
    print(f"{mp4}  {mp4.stat().st_size:,} bytes")


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "steps",
        nargs="?",
        default=str(ROOT / "guide" / "steps.json"),
        help="Step metadata from tools/guide_deck.mjs (default: guide/steps.json)",
    )
    parser.add_argument(
        "--out",
        help="Detailed deck path (default: ACT-detailed-guide.pptx for ACT or <slug>-detailed-guide.pptx)",
    )
    parser.add_argument(
        "--mirror",
        help="Mirror deck path (default: <guide folder>/<slug>-guide.pptx)",
    )
    parser.add_argument(
        "--skip-video",
        action="store_true",
        help="Do not convert demo.webm to demo.mp4 (use after a VIDEO=0 capture)",
    )
    args = parser.parse_args()

    steps_path = Path(args.steps)
    if not steps_path.is_absolute():
        root_relative = ROOT / steps_path
        if root_relative.exists():
            steps_path = root_relative
    if not steps_path.exists():
        sys.exit(f"No steps file: {steps_path}. Run tools/guide_deck.mjs first.")

    data = json.loads(steps_path.read_text(encoding="utf-8"))
    base = steps_path.parent
    slug = data.get("slug") or "app"
    default_name = "ACT-detailed-guide.pptx" if slug == "act" else f"{slug}-detailed-guide.pptx"
    detailed = Path(args.out) if args.out else base / default_name
    mirror = Path(args.mirror) if args.mirror else base / f"{slug}-guide.pptx"
    preview = base / "preview.html"
    webm = base / "demo.webm"
    mp4 = base / "demo.mp4"

    if not args.skip_video:
        convert_video(webm, mp4)

    detailed.parent.mkdir(parents=True, exist_ok=True)
    mirror.parent.mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env["OUT_PATH"] = str(detailed)
    env["PREVIEW_PATH"] = str(preview)
    builder = ROOT / "tools" / "build_guide_pptx.py"
    try:
        subprocess.run([sys.executable, str(builder), str(steps_path)], check=True, env=env)
    except subprocess.CalledProcessError as error:
        sys.exit(f"Guide deck build failed ({error.returncode}).")

    if detailed.resolve() != mirror.resolve():
        shutil.copyfile(detailed, mirror)
    if detailed.read_bytes() != mirror.read_bytes():
        sys.exit(f"Mirror deck does not match {detailed}: {mirror}")
    print(f"{mirror}  mirror copy")
    return 0


if __name__ == "__main__":
    sys.exit(main())
