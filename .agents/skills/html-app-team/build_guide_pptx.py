#!/usr/bin/env python3
"""Build an app-shaped step-by-step PPTX guide and an HTML preview.

The slides use the palette, cards, labels and workspace structure of the app
that was captured. Each guide comes from guide/steps.json, guide/sections.json
and their screenshots.

Usage: python tools/build_guide_pptx.py [guide/steps.json]
"""
import html
import json
import math
import os
import sys
from datetime import date
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
STEPS_PATH = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "guide" / "steps.json"
if not STEPS_PATH.exists():
    sys.exit(f"No steps file: {STEPS_PATH}. Run tools/guide_deck.mjs first.")

data = json.loads(STEPS_PATH.read_text(encoding="utf-8"))
base = STEPS_PATH.parent
steps = data.get("steps") or []
if not steps:
    sys.exit("The steps file has no steps.")
sections_path = base / "sections.json"
sections = []
if sections_path.exists():
    sections = json.loads(sections_path.read_text(encoding="utf-8")).get("sections") or []

for step in steps:
    if not step.get("title") or not step.get("text"):
        sys.exit(f"Step {step.get('n')}: title or text is empty.")
    if not (base / step["image"]).exists():
        sys.exit(f"Step {step.get('n')}: missing image {step['image']}")
for section in sections:
    if not section.get("title") or not section.get("text"):
        sys.exit(f"Section {section.get('n')}: title or text is empty.")
    section["_zoom"] = section.get("zoom") or section.get("image")
    if not section["_zoom"] or not (base / section["_zoom"]).exists():
        sys.exit(f"Section {section.get('n')}: missing zoom image {section.get('zoom') or section.get('image')}")
    if not section.get("fields"):
        sys.exit(f"Section {section.get('n')}: no fields")

# App palettes. The values come from the live app theme in guide.json /
# guide.manager.json. These defaults keep the builder usable with older specs.
DEFAULT_THEMES = {
    "act": {
        "bg": "F1F5F9", "surface": "FFFFFF", "surfaceAlt": "F8FAFC",
        "ink": "0F172A", "muted": "64748B", "accent": "2563EB",
        "accentSoft": "DBEAFE", "accent2": "2563EB", "border": "CBD5E1",
        "danger": "EF4444", "success": "22C55E", "warn": "EAB308",
        "font": "Segoe UI",
    },
    "manager": {
        "bg": "0B1020", "surface": "121A2D", "surfaceAlt": "18233A",
        "ink": "EEF3FF", "muted": "9AABC9", "accent": "70A7FF",
        "accentSoft": "22314F", "accent2": "8B7CFF", "border": "283652",
        "danger": "FF7485", "success": "56D69C", "warn": "FFC766",
        "font": "Segoe UI",
    },
}
theme = data.get("theme") or {}
slug = (data.get("slug") or "").lower()
app_name = data.get("app") or "App"
kind = theme.get("kind") or ("manager" if "manager" in slug or "manager" in app_name.lower() else "act")
if kind not in DEFAULT_THEMES:
    kind = "act"
palette = dict(DEFAULT_THEMES[kind])
palette.update({key: value for key, value in theme.items() if value})

BG = RGBColor.from_string(palette["bg"])
SURFACE = RGBColor.from_string(palette["surface"])
SURFACE_ALT = RGBColor.from_string(palette["surfaceAlt"])
INK = RGBColor.from_string(palette["ink"])
MUTED = RGBColor.from_string(palette["muted"])
ACCENT = RGBColor.from_string(palette["accent"])
ACCENT_SOFT = RGBColor.from_string(palette["accentSoft"])
ACCENT2 = RGBColor.from_string(palette["accent2"])
BORDER = RGBColor.from_string(palette["border"])
WHITE = RGBColor.from_string("FFFFFF")
FONT = palette["font"]
BUILD = data.get("build") or "n/a"
TITLE = data.get("title") or "Step-by-step guide"
SUBTITLE = data.get("subtitle") or ""
for key in ("headerTitle", "headerEyebrow", "closingTitle", "closingSubtitle", "closingRows"):
    if not data.get(key):
        sys.exit(f"Guide spec is missing {key}.")
if not all(isinstance(row, dict) and row.get("tag") and row.get("label") for row in data["closingRows"]):
    sys.exit("Guide spec closingRows must have a tag and a label.")
HEADER_EYEBROW = data["headerEyebrow"]
HEADER_TITLE = data["headerTitle"]
CLOSING_TITLE = data["closingTitle"]
CLOSING_SUBTITLE = data["closingSubtitle"]
CLOSING_ROWS = [(row["tag"], row["label"]) for row in data["closingRows"]]
if not 1 <= len(CLOSING_ROWS) <= 6:
    sys.exit("Guide spec closingRows must have 1 to 6 rows.")

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
SW = prs.slide_width
title_layout = prs.slide_layouts[0]
title_only_layout = prs.slide_layouts[5]

M = Inches(0.52)
RIGHT = SW - M
HDR_H = Inches(0.78)
CARD_TOP = Inches(1.04)
CARD_H = Inches(5.78)
FOOT_RULE_Y = Inches(6.98)
FOOT_TEXT_Y = Inches(7.04)
ACT_RAIL_W = Inches(1.05)
ACT_COPY_W = Inches(3.55)
ACT_COL_GAP = Inches(0.18)
MANAGER_LEFT_W = Inches(4.35)
GAP = Inches(0.24)
INNER_X = Inches(0.20)
PILL_H = Inches(0.28)
SECTION_TEXT_H = Inches(1.14)
SECTION_RULE_Y = CARD_TOP + Inches(2.72)
SECTION_FIELDS_Y = CARD_TOP + Inches(2.86)
SECTION_FIELDS_H = CARD_H - Inches(3.04)


def add_shape(slide, shape_type, left, top, width, height, fill=None, line=None, line_width=0.75, radius=None):
    item = slide.shapes.add_shape(shape_type, left, top, width, height)
    if fill is None:
        item.fill.background()
    else:
        item.fill.solid()
        item.fill.fore_color.rgb = fill
    if line is None:
        item.line.fill.background()
    else:
        item.line.color.rgb = line
        item.line.width = Pt(line_width)
    item.shadow.inherit = False
    if radius is not None and shape_type == MSO_SHAPE.ROUNDED_RECTANGLE:
        item.adjustments[0] = radius
    return item


def add_rule(slide, left, top, width, color=BORDER):
    return add_shape(slide, MSO_SHAPE.RECTANGLE, left, top, width, Pt(0.75), fill=color)


def panel(slide, left, top, width, height, fill=None, line=None, radius=0.055):
    return add_shape(
        slide,
        MSO_SHAPE.ROUNDED_RECTANGLE,
        left,
        top,
        width,
        height,
        fill=fill if fill is not None else SURFACE,
        line=line if line is not None else BORDER,
        radius=radius,
    )


def set_bg(slide):
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = BG


def textbox(slide, left, top, width, height, anchor=MSO_ANCHOR.TOP):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    return tf


def add_runs(tf, runs, size, first=False, align=PP_ALIGN.LEFT, space_after=0, line_spacing=1.0):
    empty_first = not tf.paragraphs[0].runs and not tf.paragraphs[0].text and len(tf.paragraphs) == 1
    paragraph = tf.paragraphs[0] if first or empty_first else tf.add_paragraph()
    paragraph.alignment = align
    paragraph.space_after = Pt(space_after)
    paragraph.line_spacing = line_spacing
    for entry in runs:
        text, color, bold = entry[:3]
        run_size = entry[3] if len(entry) > 3 else size
        run = paragraph.add_run()
        run.text = text
        run.font.name = FONT
        run.font.size = Pt(run_size)
        run.font.bold = bold
        run.font.color.rgb = color
    return paragraph


def set_text(tf, text, size, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, line_spacing=1.0):
    tf.clear()
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    add_runs(tf, [(text, color, bold)], size, first=True, align=align, line_spacing=line_spacing)


def bring_front(slide, shape):
    element = shape._element
    parent = element.getparent()
    parent.remove(element)
    slide.shapes._spTree.append(element)


def use_title(slide, text, left, top, width, height, size, color=INK, bold=True, line_spacing=0.95):
    shape = slide.shapes.title
    shape.left, shape.top, shape.width, shape.height = left, top, width, height
    set_text(shape.text_frame, text, size, color, bold, line_spacing=line_spacing)
    bring_front(slide, shape)
    return shape


def use_subtitle(slide, text, left, top, width, height, size, color=MUTED, line_spacing=1.1):
    shape = slide.placeholders[1]
    shape.left, shape.top, shape.width, shape.height = left, top, width, height
    set_text(shape.text_frame, text, size, color, False, line_spacing=line_spacing)
    bring_front(slide, shape)
    return shape


def pill_width(text, size=8, pad=0.34):
    return Inches(max(0.62, len(text) * size * 0.58 / 72.0 + pad))


def pill(slide, text, left, top, width, height, fill, color, size=8, bold=True, border=None):
    item = add_shape(
        slide,
        MSO_SHAPE.ROUNDED_RECTANGLE,
        left,
        top,
        width,
        height,
        fill=fill,
        line=border,
        radius=0.5,
    )
    tf = item.text_frame
    tf.word_wrap = False
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.margin_left = tf.margin_right = Inches(0.05)
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    set_text(tf, text, size, color, bold, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    return item


def app_header(slide, right_text):
    if kind == "manager":
        add_shape(slide, MSO_SHAPE.RECTANGLE, 0, 0, SW, HDR_H, fill=SURFACE)
        add_shape(slide, MSO_SHAPE.RECTANGLE, 0, 0, int(SW * 0.58), Inches(0.055), fill=ACCENT)
        add_shape(slide, MSO_SHAPE.RECTANGLE, int(SW * 0.58), 0, SW - int(SW * 0.58), Inches(0.055), fill=ACCENT2)
        add_rule(slide, 0, HDR_H - Pt(0.75), SW)
        add_runs(textbox(slide, M, Inches(0.12), Inches(3.0), Inches(0.18)), [(HEADER_EYEBROW, ACCENT, True)], 8.5)
        add_runs(textbox(slide, M, Inches(0.30), Inches(5.4), Inches(0.34)), [(HEADER_TITLE, INK, True)], 13)
        right_w = max(Inches(1.55), pill_width(right_text, 8))
        pill(slide, right_text, RIGHT - right_w, Inches(0.24), right_w, Inches(0.30), SURFACE_ALT, ACCENT, 8, border=BORDER)
    else:
        add_shape(slide, MSO_SHAPE.RECTANGLE, 0, 0, SW, HDR_H, fill=SURFACE)
        add_rule(slide, 0, HDR_H - Pt(0.75), SW)
        logo = add_shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, M, Inches(0.19), Inches(0.40), Inches(0.40), fill=ACCENT, radius=0.22)
        tf = logo.text_frame
        tf.word_wrap = False
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        set_text(tf, HEADER_EYEBROW, 8.5, WHITE, True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
        add_runs(textbox(slide, Inches(1.06), Inches(0.12), Inches(8.9), Inches(0.30)), [(HEADER_TITLE, INK, True)], 11.5)
        add_runs(
            textbox(slide, Inches(1.06), Inches(0.40), Inches(8.9), Inches(0.22)),
            [(f"{app_name}  ·  build {BUILD}  ·  fixture capture", MUTED, False)],
            8.5,
        )
        right_w = max(Inches(1.55), pill_width(right_text, 8))
        pill(slide, right_text, RIGHT - right_w, Inches(0.24), right_w, Inches(0.30), ACCENT_SOFT, ACCENT, 8)


def slide_footer(slide, right_text, left_text=None):
    add_rule(slide, M, FOOT_RULE_Y, SW - 2 * M)
    left_text = left_text or f"{app_name}  ·  build {BUILD}  ·  fixture data"
    add_runs(textbox(slide, M, FOOT_TEXT_Y, Inches(8.6), Inches(0.24)), [(left_text, MUTED, False)], 8.5)
    tf = textbox(slide, Inches(8.4), FOOT_TEXT_Y, RIGHT - Inches(8.4), Inches(0.24))
    add_runs(tf, [(right_text, MUTED, False)], 8.5, first=True, align=PP_ALIGN.RIGHT)


def screenshot_panel(slide, image, left, top, width, height, alt):
    panel(slide, left, top, width, height, fill=SURFACE, line=BORDER, radius=0.04)
    pad = Inches(0.11)
    pic = slide.shapes.add_picture(str(image), left, top)
    scale = min((width - 2 * pad) / pic.width, (height - 2 * pad) / pic.height)
    pic.width = int(pic.width * scale)
    pic.height = int(pic.height * scale)
    pic.left = int(left + (width - pic.width) / 2)
    pic.top = int(top + (height - pic.height) / 2)
    pic.line.color.rgb = BORDER
    pic.line.width = Pt(0.75)
    pic._element.nvPicPr.cNvPr.set("descr", alt)
    return pic


def field_pairs(fields):
    return [
        (field if isinstance(field, str) else field.get("name", ""), "" if isinstance(field, str) else field.get("note", ""))
        for field in fields
    ]


def add_act_rail(slide, mode, count, active):
    panel(slide, M, CARD_TOP, ACT_RAIL_W, CARD_H)
    label = "STEPS" if mode == "step" else "SECTIONS"
    add_runs(
        textbox(slide, M + Inches(0.12), CARD_TOP + Inches(0.18), ACT_RAIL_W - Inches(0.24), Inches(0.18)),
        [(label, ACCENT, True)],
        6.8,
    )
    gap = Inches(0.045)
    usable = CARD_H - Inches(0.60) - gap * (count - 1)
    item_h = int(min(Inches(0.30), usable / max(1, count)))
    if item_h < Inches(0.16):
        raise RuntimeError(f"Too many {mode}s for the rail: {count}")
    y = CARD_TOP + Inches(0.46)
    for number in range(1, count + 1):
        text = f"{number:02d}" if mode == "step" else f"S{number:02d}"
        selected = number == active
        pill(
            slide,
            text,
            M + Inches(0.12),
            y,
            ACT_RAIL_W - Inches(0.24),
            item_h,
            ACCENT if selected else SURFACE_ALT,
            WHITE if selected else MUTED,
            7.5,
            bold=True,
            border=None if selected else BORDER,
        )
        y += item_h + gap


def estimated_lines(text, size, width_in):
    width_pt = width_in * 72.0
    chars_per_line = max(6, int(width_pt / (size * 0.56)))
    return max(1, math.ceil(len(text) / chars_per_line))


def field_line_text(name, note):
    if kind == "manager":
        return f"{name.upper()} {note}"
    return f"{name} · {note}"


def field_style_parts(name, note, size):
    if kind == "manager":
        runs = [(name.upper() + "  ", MUTED, True, max(7.0, size - 0.5))]
        if note:
            runs.append((note, INK, False, size))
        return runs
    runs = [(name, INK, True, size)]
    if note:
        runs.append((" · " + note, MUTED, False, size))
    return runs


def fit_columns(columns, col_w, height_pt):
    width_in = col_w / 914400.0
    for size in (10.5, 10.0, 9.5, 9.0, 8.5, 8.0, 7.5):
        for gap in (4.0, 3.0, 2.0, 1.5):
            fits = True
            for column in columns:
                lines = sum(estimated_lines(field_line_text(name, note), size, width_in) for name, note in column)
                total = lines * size * 1.22 + max(0, len(column) - 1) * gap
                if total > height_pt - 6:
                    fits = False
                    break
            if fits:
                return size, gap
    return None


def use_two_columns(fields):
    if kind != "manager":
        return False
    pairs = field_pairs(fields)
    single_width = MANAGER_LEFT_W - 2 * INNER_X
    return fit_columns([pairs], single_width, SECTION_FIELDS_H / 12700.0) is None


def add_fields(slide, fields, left, top, width, height):
    pairs = field_pairs(fields)
    if use_two_columns(fields):
        per_col = math.ceil(len(pairs) / 2)
        columns = [pairs[:per_col], pairs[per_col:]]
        col_gap = Inches(0.16)
        col_w = int((width - col_gap) / 2)
    else:
        columns = [pairs]
        col_gap = 0
        col_w = width
    chosen = fit_columns(columns, col_w, height / 12700.0)
    if not chosen:
        raise RuntimeError(f"Field list does not fit on the slide: {len(pairs)} fields")
    size, gap = chosen
    for col_index, column in enumerate(columns):
        col_left = left + col_index * (col_w + col_gap) if len(columns) > 1 else left
        tf = textbox(slide, col_left, top, col_w, height)
        for index, (name, note) in enumerate(column):
            add_runs(
                tf,
                field_style_parts(name, note, size),
                size,
                first=(index == 0),
                space_after=gap if index < len(column) - 1 else 0,
                line_spacing=1.02,
            )


def step_title_size(text):
    length = len(text)
    if length <= 28:
        return 23
    if length <= 38:
        return 21.5
    return 19.5


def section_title_size(text):
    length = len(text)
    if length <= 22:
        return 21
    if length <= 32:
        return 19.5
    return 18


def section_text_size(text):
    length = len(text)
    if length <= 170:
        return 11.5
    if length <= 225:
        return 11.0
    if length <= 250:
        return 10.0
    return 9.8


def slide_notes(slide, text):
    slide.notes_slide.notes_text_frame.text = text


def content_slide(mode, item, count):
    slide = prs.slides.add_slide(title_only_layout)
    set_bg(slide)
    if mode == "step":
        app_header(slide, f"STEP {item['n']:02d} / {count:02d}")
    else:
        app_header(slide, f"SECTION S{item['n']:02d} / {count:02d}")
    if kind == "act":
        add_act_rail(slide, mode, count, item["n"])
        left_x, left_w = M + ACT_RAIL_W + ACT_COL_GAP, ACT_COPY_W
    else:
        left_x, left_w = M, MANAGER_LEFT_W
    panel(slide, left_x, CARD_TOP, left_w, CARD_H)
    inner_x = left_x + INNER_X
    inner_w = left_w - 2 * INNER_X
    frame_left = left_x + left_w + GAP
    return slide, inner_x, inner_w, frame_left, RIGHT - frame_left


def tag_and_count(slide, tag_text, count_text, inner_x, inner_w):
    pill(slide, tag_text, inner_x, CARD_TOP + Inches(0.24), pill_width(tag_text, 8, pad=0.34), PILL_H, ACCENT_SOFT, ACCENT, 8)
    add_runs(
        textbox(slide, inner_x + inner_w - Inches(1.30), CARD_TOP + Inches(0.29), Inches(1.30), Inches(0.20)),
        [(count_text, MUTED, False)],
        8.5,
        first=True,
        align=PP_ALIGN.RIGHT,
    )


# Title slide.
slide = prs.slides.add_slide(title_layout)
set_bg(slide)
app_header(slide, "DETAILED GUIDE")
panel(slide, M, CARD_TOP, Inches(6.58), CARD_H)
add_shape(slide, MSO_SHAPE.RECTANGLE, M + Inches(0.02), CARD_TOP + Inches(0.34), Inches(0.055), Inches(0.70), fill=ACCENT)
eyebrow_tf = textbox(slide, M + Inches(0.36), CARD_TOP + Inches(0.36), Inches(5.8), Inches(0.22))
add_runs(eyebrow_tf, [(f"DETAILED GUIDE  ·  {app_name.upper()}", ACCENT, True)], 9)
title_size = 34 if len(TITLE) <= 28 else 29
use_title(slide, TITLE, M + Inches(0.36), CARD_TOP + Inches(0.76), Inches(5.86), Inches(1.50), title_size, INK, True, line_spacing=0.98)
use_subtitle(slide, SUBTITLE, M + Inches(0.36), CARD_TOP + Inches(2.38), Inches(5.80), Inches(1.20), 14.5, MUTED, line_spacing=1.16)
chips = [(f"{len(steps)} steps", True), (f"{len(sections)} sections", False), (f"build {BUILD}", False)]
chip_x = M + Inches(0.36)
chip_y = CARD_TOP + Inches(3.86)
for text, strong in chips:
    width = pill_width(text, 8.5, pad=0.38)
    if chip_x + width > M + Inches(6.22):
        chip_x = M + Inches(0.36)
        chip_y += Inches(0.39)
    pill(slide, text, chip_x, chip_y, width, Inches(0.29), ACCENT_SOFT if strong else SURFACE_ALT, ACCENT if strong else MUTED, 8.5, bold=strong, border=None if strong else BORDER)
    chip_x += width + Inches(0.10)
fine_tf = textbox(slide, M + Inches(0.36), CARD_TOP + Inches(4.82), Inches(5.80), Inches(0.60))
add_runs(fine_tf, [("Captured from the running app with fixture data. The video follows the same path.", MUTED, False)], 9.5, line_spacing=1.15)

preview_left = Inches(7.34)
preview_w = RIGHT - preview_left
panel(slide, preview_left, CARD_TOP, preview_w, CARD_H)
add_runs(textbox(slide, preview_left + Inches(0.24), CARD_TOP + Inches(0.22), Inches(3.5), Inches(0.22)), [("LIVE APP VIEW", ACCENT, True)], 8.5)
first_step = steps[0]
preview_pic = slide.shapes.add_picture(str(base / first_step["image"]), preview_left + Inches(0.24), CARD_TOP + Inches(0.62))
max_w = preview_w - Inches(0.48)
max_h = Inches(4.34)
scale = min(max_w / preview_pic.width, max_h / preview_pic.height)
preview_pic.width = int(preview_pic.width * scale)
preview_pic.height = int(preview_pic.height * scale)
preview_pic.left = int(preview_left + (preview_w - preview_pic.width) / 2)
preview_pic.top = int(CARD_TOP + Inches(0.62) + (max_h - preview_pic.height) / 2)
preview_pic.line.color.rgb = BORDER
preview_pic.line.width = Pt(0.75)
preview_pic._element.nvPicPr.cNvPr.set("descr", f"Live app view: {first_step['title']}")
cap_tf = textbox(slide, preview_left + Inches(0.24), CARD_TOP + Inches(5.22), preview_w - Inches(0.48), Inches(0.24))
add_runs(cap_tf, [("Fixture data  ·  captured from the running app", MUTED, False)], 8.5, first=True, align=PP_ALIGN.CENTER)
slide_footer(slide, f"Detailed guide  ·  {date.today().isoformat()}")
slide_notes(slide, f"{SUBTITLE}\n\n{len(steps)} steps and {len(sections)} sections. Every image is captured from the running app with fixture data.")

# Step slides.
for step in steps:
    slide, inner_x, inner_w, frame_left, frame_w = content_slide("step", step, len(steps))
    tag_and_count(slide, f"STEP {step['n']:02d}", f"of {len(steps)} steps", inner_x, inner_w)
    use_title(slide, step["title"], inner_x, CARD_TOP + Inches(0.68), inner_w, Inches(1.12), step_title_size(step["title"]), INK, True, line_spacing=0.98)
    body_tf = textbox(slide, inner_x, CARD_TOP + Inches(1.96), inner_w, Inches(3.45))
    add_runs(body_tf, [(step["text"], MUTED, False)], 13 if kind == "act" else 13.5, line_spacing=1.18)
    screenshot_panel(slide, base / step["image"], frame_left, CARD_TOP, frame_w, CARD_H, f"Step {step['n']}: {step['title']}")
    slide_footer(slide, f"Step {step['n']:02d} of {len(steps):02d}")
    action = step.get("action") or ""
    slide_notes(slide, f"{step['text']}\n\nAction: {action}" if action else step["text"])

# Section slides.
for section in sections:
    slide, inner_x, inner_w, frame_left, frame_w = content_slide("section", section, len(sections))
    tag_and_count(slide, f"SECTION S{section['n']:02d}", f"of {len(sections)} sections", inner_x, inner_w)
    use_title(slide, section["title"], inner_x, CARD_TOP + Inches(0.66), inner_w, Inches(0.78), section_title_size(section["title"]), INK, True, line_spacing=0.96)
    text_tf = textbox(slide, inner_x, CARD_TOP + Inches(1.50), inner_w, SECTION_TEXT_H)
    add_runs(text_tf, [(section["text"], MUTED, False)], section_text_size(section["text"]), line_spacing=1.14)
    add_rule(slide, inner_x, SECTION_RULE_Y, inner_w)
    add_fields(slide, section.get("fields") or [], inner_x, SECTION_FIELDS_Y, inner_w, SECTION_FIELDS_H)
    screenshot_panel(slide, base / section["_zoom"], frame_left, CARD_TOP, frame_w, CARD_H, f"Section {section['n']}: {section['title']}")
    slide_footer(slide, f"Section S{section['n']:02d} of {len(sections):02d}")
    field_notes = "; ".join(" · ".join(part for part in pair if part) for pair in field_pairs(section.get("fields") or []))
    slide_notes(slide, f"{section['text']}\n\nFields: {field_notes}")

# Closing slide.
slide = prs.slides.add_slide(title_layout)
set_bg(slide)
app_header(slide, "GUIDE COMPLETE")
left_w = Inches(6.55)
panel(slide, M, CARD_TOP, left_w, CARD_H)
add_shape(slide, MSO_SHAPE.RECTANGLE, M + Inches(0.02), CARD_TOP + Inches(0.34), Inches(0.055), Inches(0.70), fill=ACCENT)
add_runs(textbox(slide, M + Inches(0.32), CARD_TOP + Inches(0.34), Inches(5.6), Inches(0.22)), [("GUIDE COMPLETE", ACCENT, True)], 9)
closing_size = 29 if len(CLOSING_TITLE) <= 28 else 24.5
use_title(slide, CLOSING_TITLE, M + Inches(0.32), CARD_TOP + Inches(0.70), left_w - Inches(0.64), Inches(1.08), closing_size, INK, True, line_spacing=0.98)
use_subtitle(slide, CLOSING_SUBTITLE, M + Inches(0.32), CARD_TOP + Inches(1.98), left_w - Inches(0.64), Inches(1.08), 12.5, MUTED, line_spacing=1.16)
row_left = M + Inches(0.32)
row_w = left_w - Inches(0.64)
row_y = CARD_TOP + Inches(3.30)
for tag, label in CLOSING_ROWS:
    add_shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, row_left, row_y, row_w, Inches(0.47), fill=SURFACE_ALT, line=BORDER, radius=0.22)
    pill(slide, tag, row_left + Inches(0.12), row_y + Inches(0.10), Inches(0.86), Inches(0.27), ACCENT_SOFT, ACCENT, 8)
    add_runs(textbox(slide, row_left + Inches(1.12), row_y + Inches(0.12), row_w - Inches(1.24), Inches(0.26)), [(label, INK, False)], 11.5)
    row_y += Inches(0.58)

index_left = M + left_w + GAP
index_w = RIGHT - index_left
panel(slide, index_left, CARD_TOP, index_w, CARD_H)
add_runs(textbox(slide, index_left + Inches(0.24), CARD_TOP + Inches(0.22), Inches(3.0), Inches(0.22)), [("SECTION INDEX", ACCENT, True)], 8.5)
add_runs(
    textbox(slide, index_left + Inches(0.24), CARD_TOP + Inches(0.50), index_w - Inches(0.48), Inches(0.20)),
    [(f"S1–S{len(sections)} in guide order", MUTED, False)],
    8.5,
)
per_col = max(1, math.ceil(len(sections) / 2))
col_gap = Inches(0.18)
col_w = (index_w - Inches(0.48) - col_gap) / 2
index_top = CARD_TOP + Inches(0.84)
index_bottom = CARD_TOP + CARD_H - Inches(0.16)
row_step = min(Inches(0.50), (index_bottom - index_top) / per_col)
for index, section in enumerate(sections):
    col = index // per_col
    row = index % per_col
    left = index_left + Inches(0.24) + col * (col_w + col_gap)
    top = index_top + row * row_step
    tf = textbox(slide, left, top, col_w, row_step)
    add_runs(
        tf,
        [(f"S{section['n']:02d}  ", ACCENT, True, 8), (section["title"], INK, False, 9)],
        9,
        first=True,
        line_spacing=1.02,
    )
slide_footer(slide, f"Detailed guide  ·  {date.today().isoformat()}")
slide_notes(
    slide,
    f"{CLOSING_SUBTITLE}\n\n{len(steps)} steps and {len(sections)} sections. The video follows the same path as the step slides with fixture data.",
)

# Save the deck.
out = Path(os.environ["OUT_PATH"]) if os.environ.get("OUT_PATH") else base / f"{data.get('slug', 'app')}-guide.pptx"
prs.save(out)

# Preview HTML with the same app palette, cards and content.
tokens = {key: palette[key] for key in ("bg", "surface", "surfaceAlt", "ink", "muted", "accent", "accentSoft", "accent2", "border", "danger", "success", "warn")}
css = """
:root{--bg:#__bg__;--surface:#__surface__;--alt:#__surfaceAlt__;--ink:#__ink__;--muted:#__muted__;--accent:#__accent__;--soft:#__accentSoft__;--accent2:#__accent2__;--border:#__border__;--danger:#__danger__;--success:#__success__;--warn:#__warn__}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "__FONT__","Segoe UI",system-ui,sans-serif}
.appbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 5vw;background:var(--surface);border-bottom:1px solid var(--border)}
.appbar.manager{background:linear-gradient(90deg,var(--accent) 0 58%,var(--accent2) 58% 100%) top/100% 5px no-repeat,var(--surface)}
.brand{display:flex;align-items:center;gap:12px}
.brand strong{display:block;font-size:14px;line-height:1.25}
.brand small{display:block;color:var(--muted);font-size:11px}
.logo{width:34px;height:34px;border-radius:8px;background:var(--accent);color:#fff;font-size:10px;font-weight:800;display:grid;place-items:center;flex:none}
.brand-mgr .mini{display:block;color:var(--accent);font-size:10px;font-weight:800;letter-spacing:.08em}
.pill{display:inline-block;padding:6px 11px;border-radius:999px;background:var(--soft);color:var(--accent);font-size:11px;font-weight:700;white-space:nowrap}
.top-pill{border:1px solid var(--border)}
.hero,.page{display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:22px;padding:22px 5vw}
.hero{grid-template-columns:minmax(0,1fr) minmax(0,.86fr);padding-top:34px;padding-bottom:10px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:24px;min-width:0}
.hero-copy h1{font-size:36px;line-height:1.08;margin:8px 0 14px;letter-spacing:-.02em}
.lead{color:var(--muted);font-size:15.5px;margin:0 0 4px;line-height:1.55}
.eyebrow{margin:0 0 8px;color:var(--accent);font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
.chip{border:1px solid var(--border);background:var(--alt);border-radius:999px;padding:5px 10px;font-size:11px;color:var(--muted)}
.chip.accent{background:var(--soft);border-color:transparent;color:var(--accent);font-weight:700}
.fine{color:var(--muted);font-size:12px;margin:16px 0 0}
.center{text-align:center}
.preview{margin:0;display:flex;flex-direction:column}
.preview img{margin:6px 0 12px}
.preview .fine{margin-top:auto}
.page{align-items:start}
.tag{display:inline-block;padding:4px 9px;border-radius:999px;background:var(--soft);color:var(--accent);font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.copy h2{font-size:25px;line-height:1.16;margin:12px 0 10px;letter-spacing:-.01em}
.body{margin:0;color:var(--muted);font-size:14px;line-height:1.6}
.fields{margin-top:16px;padding-top:13px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px;font-size:12.5px;line-height:1.4}
.field b{color:var(--ink)}
.field span{color:var(--muted)}
.fields.two{display:grid;grid-template-columns:1fr 1fr;gap:6px 16px}
.kind-manager .field b{color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.03em}
.kind-manager .field span{color:var(--ink);margin-left:6px}
.shot{margin:0;padding:10px;display:flex;flex-direction:column}
.shot img,.preview img{width:100%;height:auto;display:block;border:1px solid var(--border);border-radius:8px;background:var(--alt)}
.shot figcaption{margin:8px 4px 0;color:var(--muted);font-size:11px}
.closing{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}
.flow{display:flex;flex-direction:column;gap:9px;margin-top:18px}
.flow-row{display:flex;align-items:center;gap:12px;background:var(--alt);border:1px solid var(--border);border-radius:12px;padding:10px 12px;font-size:13px}
.flow-row span{background:var(--soft);color:var(--accent);border-radius:999px;padding:3px 9px;font-size:10px;font-weight:800;white-space:nowrap}
.index ol{list-style:none;margin:14px 0 0;padding:0;columns:2;column-gap:22px}
.index li{break-inside:avoid;margin:0 0 8px;font-size:12px;line-height:1.35}
.index li b{color:var(--accent);margin-right:6px;font-size:10px}
.index p{margin:0;color:var(--muted);font-size:12px}
footer.site{display:flex;justify-content:space-between;gap:14px;padding:18px 5vw 32px;color:var(--muted);font-size:11px}
@media(max-width:860px){.hero,.page,.closing{grid-template-columns:1fr}.index ol{columns:1}.top-pill{display:none}.hero-copy h1{font-size:30px}}
"""
css = css.replace("__FONT__", FONT)
for key, value in tokens.items():
    css = css.replace(f"__{key}__", value)

esc = html.escape
total_slides = len(steps) + len(sections) + 2
if kind == "manager":
    brand_html = (
        f'<div class="brand"><div class="brand-mgr"><span class="mini">{esc(HEADER_EYEBROW)}</span>'
        f'<strong>{esc(HEADER_TITLE)}</strong><small>{esc(app_name)} · build {esc(BUILD)}</small></div></div>'
    )
else:
    brand_html = (
        f'<div class="brand"><span class="logo">{esc(HEADER_EYEBROW)}</span><div><strong>{esc(HEADER_TITLE)}</strong>'
        f'<small>{esc(app_name)} · build {esc(BUILD)}</small></div></div>'
    )

step_cards = []
for step in steps:
    step_cards.append(
        f'<section class="page" id="step-{step["n"]:02d}">'
        f'<div class="card copy"><span class="tag">Step {step["n"]:02d} of {len(steps):02d}</span>'
        f'<h2>{esc(step["title"])}</h2><p class="body">{esc(step["text"])}</p></div>'
        f'<figure class="card shot"><img src="{esc(step["image"])}" alt="Step {step["n"]}: {esc(step["title"])}">'
        f'<figcaption>Step {step["n"]:02d} · live app capture</figcaption></figure></section>'
    )
section_cards = []
field_sep = "" if kind == "manager" else " · "
for section in sections:
    section_fields = section.get("fields") or []
    field_rows = "".join(
        f'<div class="field"><b>{esc(name)}</b><span>{field_sep}{esc(note)}</span></div>'
        for name, note in field_pairs(section_fields)
    )
    fields_class = "fields two" if use_two_columns(section_fields) else "fields"
    section_cards.append(
        f'<section class="page" id="section-s{section["n"]:02d}">'
        f'<div class="card copy"><span class="tag">Section S{section["n"]:02d} of {len(sections):02d}</span>'
        f'<h2>{esc(section["title"])}</h2><p class="body">{esc(section["text"])}</p>'
        f'<div class="{fields_class}">{field_rows}</div></div>'
        f'<figure class="card shot"><img src="{esc(section["_zoom"])}" alt="Section {section["n"]}: {esc(section["title"])}">'
        f'<figcaption>Section S{section["n"]:02d} · zoomed app capture</figcaption></figure></section>'
    )
flow_html = "".join(f'<div class="flow-row"><span>{esc(tag)}</span>{esc(label)}</div>' for tag, label in CLOSING_ROWS)
index_html = "".join(f'<li><b>S{section["n"]:02d}</b>{esc(section["title"])}</li>' for section in sections)
preview = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(TITLE)}</title>
<style>{css}</style>
</head>
<body class="kind-{kind}">
<header class="appbar {kind}">
{brand_html}
<span class="pill top-pill">Detailed guide · {total_slides} slides</span>
</header>
<section class="hero">
<div class="card hero-copy">
<p class="eyebrow">Detailed guide · fixture capture</p>
<h1>{esc(TITLE)}</h1>
<p class="lead">{esc(SUBTITLE)}</p>
<div class="chips"><span class="chip accent">{len(steps)} steps</span><span class="chip accent">{len(sections)} sections</span><span class="chip">build {esc(BUILD)}</span></div>
<p class="fine">Captured from the running app with fixture data. The video follows the same path.</p>
</div>
<figure class="card preview">
<p class="eyebrow">Live app view</p>
<img src="{esc(steps[0]["image"])}" alt="Live app view: {esc(steps[0]["title"])}">
<p class="fine center">Fixture data · captured from the running app</p>
</figure>
</section>
<main>
{''.join(step_cards)}
{''.join(section_cards)}
<section class="page closing" id="guide-complete">
<div class="card copy"><span class="tag">Guide complete</span><h2>{esc(CLOSING_TITLE)}</h2><p class="body">{esc(CLOSING_SUBTITLE)}</p><div class="flow">{flow_html}</div></div>
<div class="card index"><p class="eyebrow">Section index</p><p>S1–S{len(sections)} in guide order</p><ol>{index_html}</ol></div>
</section>
</main>
<footer class="site"><span>{esc(app_name)} · build {esc(BUILD)} · {len(steps)} steps · {len(sections)} sections · captured from the running app</span><span>{date.today().isoformat()}</span></footer>
</body>
</html>
"""
preview_path = Path(os.environ["PREVIEW_PATH"]) if os.environ.get("PREVIEW_PATH") else base / "preview.html"
preview_path.write_text(preview, encoding="utf-8")

# Check after export: slide count, titles, notes, bounds, pictures, alt text and field text.
check = Presentation(str(out))
expected = 1 + len(steps) + len(sections) + 1
if len(check.slides) != expected:
    sys.exit(f"Slide count is {len(check.slides)}, expected {expected}.")
for index, slide in enumerate(check.slides, start=1):
    title = slide.shapes.title
    if title is None or not title.text.strip():
        sys.exit(f"Slide {index} has no real title placeholder.")
    if not slide.notes_slide.notes_text_frame.text.strip():
        sys.exit(f"Slide {index} has no speaker notes.")
    for shape in slide.shapes:
        if shape.left < 0 or shape.top < 0 or shape.left + shape.width > check.slide_width + 12700 or shape.top + shape.height > check.slide_height + 12700:
            sys.exit(f"Slide {index} has a shape outside the slide bounds.")
for position, slide in enumerate(list(check.slides)[1:-1], start=1):
    pictures = [s for s in slide.shapes if s.shape_type == MSO_SHAPE_TYPE.PICTURE]
    if not pictures:
        sys.exit(f"Slide {position + 1} has no picture.")
    if not all((s._element.nvPicPr.cNvPr.get("descr") or "").strip() for s in pictures):
        sys.exit(f"Slide {position + 1} has a picture without alt text.")
    all_text = "\n".join(s.text for s in slide.shapes if s.has_text_frame)
    all_text_lower = all_text.lower()
    if position <= len(steps):
        step = steps[position - 1]
        if step["title"].lower() not in all_text_lower or step["text"].lower() not in all_text_lower:
            sys.exit(f"Slide {position + 1} is missing step text.")
    else:
        section = sections[position - len(steps) - 1]
        for field in section.get("fields") or []:
            name = field if isinstance(field, str) else field.get("name", "")
            note = "" if isinstance(field, str) else field.get("note", "")
            if name.lower() not in all_text_lower or (note and note.lower() not in all_text_lower):
                sys.exit(f"Slide {position + 1} is missing field text: {name}")
first_text = "\n".join(s.text for s in check.slides[0].shapes if s.has_text_frame)
last_text = "\n".join(s.text for s in check.slides[len(check.slides) - 1].shapes if s.has_text_frame)
if HEADER_TITLE not in first_text or TITLE not in first_text:
    sys.exit("The title slide is missing the guide title or header title.")
if CLOSING_TITLE not in last_text or CLOSING_SUBTITLE not in last_text:
    sys.exit("The closing slide is missing the closing copy.")
for tag, label in CLOSING_ROWS:
    if tag not in last_text or label not in last_text:
        sys.exit(f"The closing slide is missing the row: {tag} {label}")
print(f"{out}  {len(check.slides)} slides  {len(steps)} steps  {len(sections)} sections  {out.stat().st_size} bytes")
print(f"{preview_path}  preview")
