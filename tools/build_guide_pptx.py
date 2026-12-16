#!/usr/bin/env python3
"""Build a step-by-step PPTX guide from guide/steps.json, guide/sections.json and their screenshots.

The process follows PPT Master (MIT, https://github.com/hugohe3/ppt-master):
a design spec, one visual baseline, speaker notes, a preview before export, a check after it.

Usage: python tools/build_guide_pptx.py [guide/steps.json]
"""
import html
import json
import os
import sys
from datetime import date
from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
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

# Design spec. The theme comes from guide.json; these are the fall defaults.
theme = data.get("theme") or {}
BG = RGBColor.from_string(theme.get("bg", "1B0D09"))
INK = RGBColor.from_string(theme.get("ink", "F8EADC"))
MUTED = RGBColor.from_string(theme.get("muted", "C99F7B"))
ACCENT = RGBColor.from_string(theme.get("accent", "E8873F"))
SOFT = RGBColor.from_string(theme.get("accentSoft", "F4A261"))
FONT = theme.get("font", "Segoe UI")
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
title_layout = prs.slide_layouts[0]
blank = prs.slide_layouts[5]


def shape(slide, kind, left, top, width, height, fill):
    item = slide.shapes.add_shape(kind, left, top, width, height)
    item.fill.solid()
    item.fill.fore_color.rgb = fill
    item.line.fill.background()
    item.shadow.inherit = False
    return item


def text_box(slide, left, top, width, height):
    box = slide.shapes.add_textbox(left, top, width, height)
    box.text_frame.word_wrap = True
    return box.text_frame


def add_text(frame, text, size, color=INK, bold=False, space_after=6):
    paragraph = frame.paragraphs[0] if not frame.paragraphs[0].runs else frame.add_paragraph()
    run = paragraph.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = FONT
    run.font.color.rgb = color
    paragraph.space_after = Pt(space_after)
    return paragraph


def frame(slide):
    """The shared visual baseline: background, top rule and footer rule."""
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = BG
    shape(slide, MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.09), ACCENT)
    shape(slide, MSO_SHAPE.RECTANGLE, Inches(0.65), Inches(7.02), Inches(12.03), Pt(1), SOFT)


def style_title(shape, text, left, top, width, height, size, color=INK, bold=True):
    """Put real title text in the title placeholder so the outline and screen readers see it."""
    shape.left, shape.top, shape.width, shape.height = left, top, width, height
    shape.text = text
    tf = shape.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.TOP
    for paragraph in tf.paragraphs:
        paragraph.alignment = PP_ALIGN.LEFT
        for run in paragraph.runs:
            run.font.size = Pt(size)
            run.font.bold = bold
            run.font.name = FONT
            run.font.color.rgb = color
    return shape


def footer(slide, text):
    add_text(text_box(slide, Inches(0.65), Inches(7.08), Inches(12.0), Inches(0.3)), text, 9, MUTED)


def badge(slide, label):
    item = shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(0.5), Inches(0.62), Inches(0.62), ACCENT)
    item.adjustments[0] = 0.18
    add_text(item.text_frame, label, 13, BG, bold=True, space_after=0)
    item.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
    item.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER


def picture(slide, image, left, top, max_width, max_height, alt="Screenshot"):
    pic = slide.shapes.add_picture(str(image), left, top)
    scale = min(max_width / pic.width, max_height / pic.height)
    pic.width = int(pic.width * scale)
    pic.height = int(pic.height * scale)
    pic.left = left + int((max_width - pic.width) / 2)
    pic.line.color.rgb = SOFT
    pic.line.width = Pt(1)
    pic._element.nvPicPr.cNvPr.set("descr", alt)
    return pic


def field_text(field):
    if isinstance(field, str):
        return field
    return f"{field.get('name', '')} — {field.get('note', '')}".strip(" —")


# Title slide.
slide = prs.slides.add_slide(title_layout)
frame(slide)
style_title(slide.shapes.title, data.get("title") or "Step-by-step guide", Inches(0.9), Inches(2.05), Inches(11.5), Inches(1.5), 40)
style_title(slide.placeholders[1], data.get("subtitle") or "", Inches(0.9), Inches(3.45), Inches(10.5), Inches(1.0), 18, MUTED, bold=False)
add_text(text_box(slide, Inches(0.9), Inches(4.35), Inches(10.5), Inches(0.5)), f"{data.get('app', 'App')}  ·  build {data.get('build', 'n/a')}  ·  {date.today().isoformat()}", 11, MUTED)
footer(slide, f"{len(steps)} steps  ·  {len(sections)} sections  ·  captured from the running app")
slide.notes_slide.notes_text_frame.text = f"{data.get('subtitle') or ''}\n\n{len(steps)} steps and {len(sections)} sections. Every image is captured from the running app."

for step in steps:
    slide = prs.slides.add_slide(blank)
    frame(slide)
    badge(slide, f"{step['n']:02d}")
    style_title(slide.shapes.title, step["title"], Inches(1.5), Inches(0.48), Inches(3.7), Inches(0.9), 25)
    add_text(text_box(slide, Inches(0.65), Inches(1.55), Inches(4.3), Inches(4.9)), step["text"], 15, MUTED, space_after=0)
    picture(slide, base / step["image"], Inches(5.3), Inches(1.25), Inches(7.4), Inches(5.6), f"Step {step['n']}: {step['title']}")
    footer(slide, f"{data.get('app', 'App')}  ·  build {data.get('build', 'n/a')}  ·  step {step['n']} of {len(steps)}")
    action = step.get("action") or ""
    slide.notes_slide.notes_text_frame.text = f"{step['text']}\n\nAction: {action}" if action else step["text"]

for section in sections:
    slide = prs.slides.add_slide(blank)
    frame(slide)
    badge(slide, f"S{section['n']}")
    style_title(slide.shapes.title, section["title"], Inches(1.5), Inches(0.48), Inches(3.7), Inches(0.9), 22)
    add_text(text_box(slide, Inches(0.65), Inches(1.35), Inches(4.3), Inches(1.5)), section["text"], 12.5, MUTED, space_after=0)
    fields = [field_text(f) for f in section.get("fields") or []]
    if fields:
        frame_box = text_box(slide, Inches(0.65), Inches(2.95), Inches(4.3), Inches(3.9))
        for index, field in enumerate(fields):
            paragraph = frame_box.paragraphs[0] if index == 0 else frame_box.add_paragraph()
            run = paragraph.add_run()
            run.text = f"• {field}"
            run.font.size = Pt(10)
            run.font.name = FONT
            run.font.color.rgb = MUTED
            paragraph.space_after = Pt(3)
    picture(slide, base / section["_zoom"], Inches(5.3), Inches(1.25), Inches(7.4), Inches(5.6), f"Section {section['n']}: {section['title']}")
    footer(slide, f"{data.get('app', 'App')}  ·  build {data.get('build', 'n/a')}  ·  section {section['n']} of {len(sections)}")
    notes = f"{section['text']}\n\nFields: " + "; ".join(fields) if fields else section["text"]
    slide.notes_slide.notes_text_frame.text = notes

# Closing slide.
slide = prs.slides.add_slide(title_layout)
frame(slide)
style_title(slide.shapes.title, "That is the tour", Inches(0.9), Inches(2.2), Inches(11.5), Inches(1.2), 40)
style_title(slide.placeholders[1], f"{len(steps)} steps and {len(sections)} sections. Trim what you do not need.", Inches(0.9), Inches(3.5), Inches(10.5), Inches(1.2), 18, MUTED, bold=False)
footer(slide, f"{data.get('app', 'App')}  ·  build {data.get('build', 'n/a')}  ·  {date.today().isoformat()}")
slide.notes_slide.notes_text_frame.text = f"{len(steps)} steps and {len(sections)} sections. Trim what you do not need. The video follows the same path as the step slides."

# Preview before export: the same pages as one HTML file, with the same theme values.
cards = []
for step in steps:
    action = step.get("action") or ""
    notes = f'<p class="notes">Action: {html.escape(action)}</p>' if action else ""
    cards.append(
        f'<section><div class="num">{step["n"]:02d}</div>'
        f'<div class="copy"><h2>{html.escape(step["title"])}</h2><p>{html.escape(step["text"])}</p>{notes}</div>'
        f'<img src="{html.escape(step["image"])}" alt="Step {step["n"]}"></section>'
    )
for section in sections:
    fields = "".join(f"<li>{html.escape(field_text(f))}</li>" for f in section.get("fields") or [])
    cards.append(
        f'<section><div class="num">S{section["n"]}</div>'
        f'<div class="copy"><h2>{html.escape(section["title"])}</h2><p>{html.escape(section["text"])}</p>'
        f'<ul>{fields}</ul></div>'
        f'<img src="{html.escape(section["_zoom"])}" alt="Section {section["n"]}"></section>'
    )
preview = f"""<!doctype html><meta charset="utf-8"><title>{html.escape(data.get('title', 'Guide'))}</title>
<style>
body{{margin:0;background:#{BG};color:#{INK};font:16px/1.5 "{FONT}",system-ui,sans-serif}}
header{{padding:48px 8vw 24px;border-top:6px solid #{ACCENT}}}
h1{{margin:0 0 8px;font-size:40px}}header p{{margin:0;color:#{MUTED}}}
section{{display:grid;grid-template-columns:1fr 2fr;gap:32px;padding:32px 8vw;border-top:1px solid #{SOFT}}}
.num{{font-size:13px;font-weight:700;color:#{ACCENT};grid-column:1/-1}}
h2{{margin:0 0 12px;font-size:26px}}.copy p{{margin:0;color:#{MUTED}}}
.copy ul{{margin:12px 0 0;padding-left:18px;color:#{MUTED};font-size:13px}}
.notes{{margin-top:16px;font-size:13px;color:#{SOFT}}}
img{{width:100%;height:auto;border:1px solid #{SOFT};border-radius:4px;align-self:start}}
footer{{padding:16px 8vw 32px;color:#{MUTED};font-size:12px}}
</style>
<header><h1>{html.escape(data.get('title', 'Guide'))}</h1><p>{html.escape(data.get('subtitle', ''))}</p></header>
{''.join(cards)}
<footer>{html.escape(data.get('app', 'App'))} · build {html.escape(data.get('build', 'n/a'))} · {len(steps)} steps · {len(sections)} sections · captured from the running app</footer>
"""
(base / "preview.html").write_text(preview, encoding="utf-8")
out = Path(os.environ["OUT_PATH"]) if os.environ.get("OUT_PATH") else base / f"{data.get('slug', 'app')}-guide.pptx"
prs.save(out)

# Check after export: the file opens, and every step and section slide has a picture, text and notes.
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
for index, slide in enumerate(list(check.slides)[1:-1], start=1):
    pictures = [s for s in slide.shapes if s.shape_type == 13]
    if not pictures:
        sys.exit(f"Slide {index + 1} has no picture.")
    if not all((s._element.nvPicPr.cNvPr.get("descr") or "").strip() for s in pictures):
        sys.exit(f"Slide {index + 1} has a picture without alt text.")
    if not any(s.has_text_frame and s.text_frame.text.strip() for s in slide.shapes):
        sys.exit(f"Slide {index + 1} has no text.")
    if not slide.notes_slide.notes_text_frame.text.strip():
        sys.exit(f"Slide {index + 1} has no speaker notes.")
    if index > len(steps) and not any(
        "•" in paragraph.text
        for s in slide.shapes if s.has_text_frame
        for paragraph in s.text_frame.paragraphs
    ):
        sys.exit(f"Slide {index + 1} has no field list.")
print(f"{out}  {len(check.slides)} slides  {len(steps)} steps  {len(sections)} sections  {out.stat().st_size} bytes")
print(f"{base / 'preview.html'}  preview")
