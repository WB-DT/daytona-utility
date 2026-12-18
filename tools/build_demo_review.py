from pathlib import Path
import json
import html
import os
import re

from docx import Document
from docx.enum.section import WD_SECTION, WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(os.environ.get("DEMO_REVIEW_DIR", "release/daytona-utility-main"))
DATA = json.loads((ROOT / "demo-review-october-2026.json").read_text(encoding="utf-8"))
HTML_OUT = ROOT / "demo-review-october-2026-review.html"
DOCX_OUT = ROOT / os.environ.get("DEMO_DOCX_NAME", "demo-review-october-2026-review-final.docx")

NAVY = "17365D"
NAVY_2 = "244A73"
GOLD = "B89345"
INK = "1B2A3A"
MUTED = "65758B"
LINE = "C9D4E2"
PALE = "F3F6FA"
PALE_BLUE = "E9F0F8"
GREEN_BG = "E7F5EC"
GREEN_TX = "176B3A"
AMBER_BG = "FFF3D6"
AMBER_TX = "7A5300"
RED_BG = "FDE8E8"
RED_TX = "9B1C1C"


def esc(value):
    return html.escape(str(value), quote=True)


def seconds(hms):
    parts = [int(x) for x in str(hms).split(":")]
    while len(parts) < 3:
        parts.append(0)
    return parts[0] * 3600 + parts[1] * 60 + parts[2]


def duration(total):
    total = int(total)
    return f"{total // 3600}h {total % 3600 // 60:02d}m"


def short_clock(value):
    match = re.match(r"^(\d{1,2}):(\d{2}):\d{2}\s*(AM|PM)$", str(value).strip(), re.I)
    if not match:
        return str(value)
    hour, minute, meridiem = match.groups()
    return f"{int(hour)}:{minute} {meridiem.upper()}"


def pretty_date(value):
    try:
        date = __import__("datetime").datetime.strptime(str(value), "%Y-%m-%d")
        return f"{date:%B} {date.day}, {date.year}"
    except Exception:
        return str(value)


def display_agent(value):
    if "," in str(value):
        last, first = [part.strip() for part in str(value).split(",", 1)]
        return f"{first} {last}"
    return str(value)


def money(value):
    return f"{int(value):,}"


def rating(code):
    return {"EE": "Exceeds", "ME": "Meets", "BE": "Below"}.get(code, "")


def rating_sentence(code):
    return f"{rating(code)} expectations" if code else "Not rated in this demo"


def chip(code):
    label = DATA["ratingLegend"].get(code, code)
    return f'<span class="rating rating-{code.lower()}" title="{esc(label)}">{esc(code)}</span>'


def arrow(trend):
    return {"up": "↑", "down": "↓", "flat": "→"}.get(trend, "→")


def kpi_table(period):
    head = "".join(f"<th scope=\"col\">{esc(v['name'])}</th>" for v in period["values"])
    cells = []
    for value in period["values"]:
        cells.append(
            f'<td><span class="metric-value">{esc(value["value"])}</span>'
            f'<span class="metric-foot"><span class="trend trend-{esc(value["trend"])}">{arrow(value["trend"])}</span>{chip(value["rating"])}</span></td>'
        )
    return (
        '<p class="table-scroll-hint">Swipe sideways to see every measure.</p>'
        '<div class="table-scroll" role="region" tabindex="0" aria-label="KPI scorecard, scroll to see every measure">'
        f'<table class="kpi-table" data-period="{esc(period["period"])}">'
        f'<caption>{esc(period["label"])} — {esc(period["period"])}</caption>'
        f'<thead><tr>{head}</tr></thead><tbody><tr>{"".join(cells)}</tr></tbody></table>'
        "</div>"
    )


def qual_card(title, items):
    body = "".join(f"<li>{esc(item)}</li>" for item in items)
    return (
        '<article class="qual-card">'
        f'<h3>{esc(title)}</h3><ul>{body}</ul></article>'
    )


def login_table(rows):
    head = ["Date", "Agent", "Login", "Logout", "Hours", "Scheduled shift", "Shift", "Break selection", "Reports to"]
    body = "".join(
        "<tr>"
        f'<th scope="row">{esc(r["date"])}</th>'
        f'<td>{esc(display_agent(r["agent"]))}</td>'
        f'<td class="num">{esc(short_clock(r["login"]))}</td>'
        f'<td class="num">{esc(short_clock(r["logout"]))}</td>'
        f'<td class="num strong">{esc(r["hours"])}</td>'
        f'<td>{esc(r["scheduled"])}</td>'
        f'<td><span class="shift shift-{esc(r["shiftType"].lower())}">{esc(r["shiftType"])}</span></td>'
        f'<td>{esc(r["break"])}</td>'
        f'<td>{esc(r["reportsTo"])}</td>'
        "</tr>"
        for r in rows
    )
    return (
        '<p class="table-scroll-hint">Swipe sideways to see every column.</p>'
        '<div class="table-scroll report-scroll" role="region" tabindex="0" aria-label="Login and Logout report, scroll to see every column">'
        '<table class="report-table" id="login-report-table">'
        '<caption>Login / Logout Report — October 2026</caption>'
        f'<thead><tr>{"".join(f"<th scope=\"col\">{esc(h)}</th>" for h in head)}</tr></thead>'
        f'<tbody>{body}</tbody></table></div>'
    )


def avaya_table(rows):
    head = ["Date", "Agent", "ACD calls", "ACD time", "AUX time", "Available", "Staffed", "Ext in", "Ext out"]
    body = "".join(
        "<tr>"
        f'<th scope="row">{esc(r["date"])}</th>'
        f'<td>{esc(display_agent(r["agent"]))}</td>'
        f'<td class="num strong">{esc(r["acdCalls"])}</td>'
        f'<td class="num">{esc(r["acdTime"])}</td>'
        f'<td class="num">{esc(r["auxTime"])}</td>'
        f'<td class="num">{esc(r["availableTime"])}</td>'
        f'<td class="num">{esc(r["staffedTime"])}</td>'
        f'<td class="num">{esc(r["extIn"])}</td>'
        f'<td class="num">{esc(r["extOut"])}</td>'
        "</tr>"
        for r in rows
    )
    return (
        '<p class="table-scroll-hint">Swipe sideways to see every column.</p>'
        '<div class="table-scroll report-scroll" role="region" tabindex="0" aria-label="Avaya report, scroll to see every column">'
        '<table class="report-table" id="avaya-report-table">'
        '<caption>Avaya Report — October 2026</caption>'
        f'<thead><tr>{"".join(f"<th scope=\"col\">{esc(h)}</th>" for h in head)}</tr></thead>'
        f'<tbody>{body}</tbody></table></div>'
    )


def build_html():
    d = DATA
    e = d["employee"]
    login = d["reports"]["login"]
    avaya = d["reports"]["avaya"]
    total_worked = sum(seconds(r["hours"]) for r in login)
    extended = sum(1 for r in login if r["shiftType"] == "Extended")
    acd_total = sum(int(r["acdCalls"]) for r in avaya)
    acd_time = sum(seconds(r["acdTime"]) for r in avaya)
    avg_acd = duration(acd_time / len(avaya)) if avaya else "—"
    aux_total = sum(seconds(r["auxTime"]) for r in avaya)
    staffed = sum(seconds(r["staffedTime"]) for r in avaya)
    ext_total = sum(int(r["extOut"]) for r in avaya)
    ee_count = sum(1 for v in d["kpis"]["thisMonth"]["values"] if v["rating"] == "EE")
    me_count = sum(1 for v in d["kpis"]["thisMonth"]["values"] if v["rating"] == "ME")
    be_count = sum(1 for v in d["kpis"]["thisMonth"]["values"] if v["rating"] == "BE")

    css = r"""
:root{--navy:#17365d;--navy2:#244a73;--gold:#b89345;--ink:#1b2a3a;--muted:#65758b;--line:#c9d4e2;--pale:#f3f6fa;--blue:#e9f0f8;--good:#176b3a;--warn:#7a5300;--bad:#9b1c1c}
*{box-sizing:border-box}
html{background:#e6edf5}
body{margin:0;color:var(--ink);background:radial-gradient(1200px 600px at 50% -200px,#f7fafc 0,#e6edf5 55%,#dfe7f1 100%);font:14px/1.55 "Segoe UI","Aptos",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.toolbar{max-width:1180px;margin:22px auto -6px;display:flex;justify-content:space-between;align-items:center;gap:16px;padding:0 4px;color:#45566c;font-size:12px}
.toolbar strong{color:var(--navy);letter-spacing:.08em;text-transform:uppercase;font-size:11px}
.toolbar .actions{display:flex;gap:10px;align-items:center}
.print-btn{border:1px solid #b8c7da;background:#fff;color:var(--navy);border-radius:8px;padding:8px 13px;font:700 12px "Segoe UI",sans-serif;cursor:pointer;box-shadow:0 1px 2px rgba(23,54,93,.06)}
.print-btn:hover{background:var(--pale)}
.sheet{width:min(1180px,calc(100% - 32px));min-width:0;margin:22px auto;background:#fff;border:1px solid #d5deea;border-top:4px solid var(--navy);box-shadow:0 18px 50px rgba(23,54,93,.12);padding:48px 54px 36px;position:relative}
.sheet::after{content:"";position:absolute;inset:0 auto 0 0;width:1px;background:linear-gradient(180deg,var(--gold),transparent 35%)}
.brandline{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:1px solid var(--line);padding-bottom:16px}
.brandmark{font:800 12px/1 "Segoe UI",sans-serif;letter-spacing:.22em;color:var(--gold);text-transform:uppercase}
.brandsub{font-size:11px;color:var(--muted);margin-top:6px}
.doc-kind{text-align:right;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.12em}
.doc-kind strong{display:block;color:var(--navy);font-size:12px;letter-spacing:.08em;margin-bottom:2px}
h1,.sheet-title{font:700 27px/1.15 Georgia,"Times New Roman",serif;color:var(--navy);letter-spacing:-.02em;margin:22px 0 4px;max-width:820px}
.deck{color:var(--muted);font-size:12.5px;margin:0 0 24px}
.identity{border-collapse:collapse;width:100%;table-layout:fixed;margin:0 0 24px;font-size:12px}
.identity th,.identity td{border:1px solid var(--line);padding:9px 11px;vertical-align:top}
.identity th{background:var(--pale);color:#4b5e76;text-align:left;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;font-weight:800;width:15%}
.identity td{width:35%;font-weight:600;color:#202f41}
.band{background:linear-gradient(100deg,var(--navy) 0%,var(--navy2) 70%,#315b87 100%);color:#fff;padding:11px 15px;margin:24px 0 0;font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
.band span{color:#f0d9a6;margin-right:8px}
.expect{background:var(--pale);border:1px solid var(--line);border-top:0;padding:12px 15px;margin:0 0 26px;color:#3e5066;font-size:12.2px}
.section-head{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;border-bottom:2px solid var(--navy);padding-bottom:7px;margin:0 0 15px}
.section-head h2{font:700 16px/1.2 Georgia,serif;color:var(--navy);margin:0;letter-spacing:-.01em}
.section-head p{margin:0;color:var(--muted);font-size:11px;max-width:480px;text-align:right}
.period-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}
.period-card,.table-scroll,.period-grid>*{min-width:0;max-width:100%}
.period-card{border:1px solid var(--line);background:#fff}
.period-top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:9px 12px;background:var(--blue);border-bottom:1px solid var(--line)}
.period-top .label{font-size:9.5px;letter-spacing:.13em;text-transform:uppercase;font-weight:800;color:#52627a}
.period-top strong{font:700 13px Georgia,serif;color:var(--navy)}
.table-scroll{width:100%;overflow:auto}
.table-scroll-hint{display:none}
.kpi-table{border-collapse:collapse;width:100%;min-width:760px;table-layout:fixed}
.kpi-table caption{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.kpi-table th{background:var(--navy);color:#fff;font-size:9px;letter-spacing:.03em;line-height:1.25;text-transform:uppercase;text-align:left;padding:9px 8px;border-right:1px solid #34577d;vertical-align:bottom;height:44px}
.kpi-table th:first-child{border-left:1px solid var(--navy)}
.kpi-table td{padding:11px 8px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);vertical-align:top}
.kpi-table tr td:first-child{border-left:1px solid var(--line)}
.metric-value{display:block;font:800 15px/1.15 "Segoe UI",sans-serif;color:#15283e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.metric-foot{display:flex;align-items:center;gap:5px;margin-top:5px}
.trend{font-weight:900;font-size:12px;line-height:1}
.trend-up{color:var(--good)}.trend-down{color:var(--bad)}.trend-flat{color:#98711e}
.rating{display:inline-flex;align-items:center;justify-content:center;min-width:25px;height:18px;padding:0 5px;border:1px solid transparent;border-radius:4px;font:800 8.5px/1 "Segoe UI",sans-serif;letter-spacing:.04em}
.rating-ee{background:var(--good);border-color:#b9dfc8;color:#e8f7ee}.rating-me{background:#f2c96b;border-color:#e0b95a;color:#4a3500}.rating-be{background:#a83232;border-color:#8f2727;color:#fff}
.unrated{font:800 16px/1 Georgia,serif;color:#8a98aa}
.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--muted);font-size:10px;margin-top:9px;align-items:center}
.legend .rating{height:17px;min-width:24px}
.legend span{display:inline-flex;align-items:center;gap:5px}
.summary-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0 0}
.summary-strip div{border:1px solid var(--line);background:var(--pale);padding:9px 11px}
.summary-strip b{display:block;font:800 17px/1.15 "Segoe UI",sans-serif;color:var(--navy)}
.summary-strip span{font-size:9.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:750}
.pagefoot{display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--line);margin-top:30px;padding-top:10px;color:#8390a2;font-size:9.5px;letter-spacing:.04em}
.pagefoot strong{color:var(--navy);font-weight:800;letter-spacing:.08em}
.qual-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:4px}
.qual-card{border:1px solid var(--line);background:#fff;border-left:3px solid var(--gold);padding:12px 14px 11px}
.qual-card h3{margin:0 0 7px;color:var(--navy);font-size:10px;letter-spacing:.1em;text-transform:uppercase;font-weight:800}
.qual-card ul{margin:0;padding-left:16px;color:#3f5064;font-size:11.2px;line-height:1.48}
.qual-card li{margin:3px 0;padding-left:2px}
.rating-block{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:18px 0}
.rating-box{border:1px solid var(--line);padding:13px 15px;background:var(--pale)}
.rating-box span{display:block;font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:800;margin-bottom:5px}
.rating-box strong{display:flex;gap:8px;align-items:center;font:700 16px Georgia,serif;color:var(--navy)}
.statement{border:1px solid var(--line);border-left:3px solid var(--navy);padding:14px 16px;font-size:11.5px;color:#3f5064;line-height:1.55;margin:18px 0}
.statement strong{color:var(--navy)}
.sig-table{border-collapse:collapse;width:100%;table-layout:fixed;margin-top:20px;font-size:11px}
.sig-table th,.sig-table td{border:1px solid var(--line);padding:12px 11px;height:40px;vertical-align:middle}
.sig-table th{background:var(--pale);color:#4b5e76;text-align:left;font-size:9px;letter-spacing:.08em;text-transform:uppercase;width:22%}
.sig-table td.sig{background:#fbfcfe}
.sig-table td.date{color:var(--muted);font-size:10px}
.page3-kicker{display:none}
.reports-head{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;border-bottom:2px solid var(--navy);padding-bottom:9px;margin-bottom:15px}
.reports-head h2{font:700 18px/1.2 Georgia,serif;color:var(--navy);margin:0}
.reports-head p{margin:0;color:var(--muted);font-size:10.5px;text-align:right;max-width:320px}
.report-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:0 0 16px}
.report-kpis div{border:1px solid var(--line);padding:9px 10px;background:linear-gradient(180deg,#fff,var(--pale))}
.report-kpis b{display:block;font:800 16px/1.2 "Segoe UI",sans-serif;color:var(--navy)}
.report-kpis span{display:block;color:var(--muted);font-size:9px;text-transform:uppercase;letter-spacing:.07em;font-weight:750;margin-top:2px}
.report-section{margin:18px 0 0}
.report-section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:5px}
.report-section-head h3{margin:0;color:var(--navy);font:700 12px Georgia,serif;letter-spacing:.02em}
.report-section-head .rows{font-size:9.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;font-weight:800}
.report-table{border-collapse:collapse;width:100%;min-width:980px;table-layout:fixed;font-size:10px}
.report-table caption{text-align:left;color:var(--muted);font-size:10px;padding:0 0 6px;font-weight:600}
.report-table th{background:var(--navy);color:#fff;font-size:8.5px;line-height:1.25;letter-spacing:.03em;text-transform:uppercase;text-align:left;padding:7px 6px;border:1px solid #34577d;position:sticky;top:0;z-index:1}
.report-table th:first-child{width:9%}.report-table th:nth-child(2){width:12%}.report-table th:nth-child(3){width:9%}
.report-table td{border:1px solid var(--line);padding:6px 6px;color:#33465b;vertical-align:middle;background:#fff}
.report-table tr:nth-child(even) td{background:var(--pale)}
.report-table th[scope="row"]{background:var(--pale);color:#263b52;font-size:10px;text-align:left;border:1px solid var(--line);position:static;text-transform:none;letter-spacing:0}
.report-table tr:nth-child(even) th[scope="row"]{background:#eaf0f7}
.report-table .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.report-table .strong{font-weight:800;color:var(--navy)}
.report-table .shift{display:inline-block;padding:2px 5px;border-radius:3px;font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:.03em;background:#eef3f9;color:#36526f}
.report-table .shift-extended{background:#fff1d8;color:#71500a}
.report-source{margin:18px 0 0;padding:9px 12px;border:1px solid var(--line);background:var(--pale);color:var(--muted);font-size:9.5px;line-height:1.45}
.report-source strong{color:var(--navy)}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:760px){
 .sheet{padding:26px 20px 24px;width:calc(100% - 18px);margin:12px auto}
 h1{font-size:22px}.brandline{flex-direction:column;gap:8px}.doc-kind{text-align:left}
 .identity,.identity tbody,.identity tr,.identity th,.identity td{display:block;width:100%}
 .identity tr{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);margin-bottom:-1px}
 .identity th,.identity td{border:0;padding:7px 9px}
 .qual-grid,.rating-block{grid-template-columns:1fr}
 .summary-strip{grid-template-columns:1fr 1fr}.report-kpis{grid-template-columns:1fr 1fr}
 .section-head{display:block}.section-head p{text-align:left;margin-top:5px}
 .reports-head{display:block}.reports-head p{text-align:left;margin-top:5px}
 .table-scroll{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#8aa2bd #eef3f9;border:1px solid #d5deea;background:#fff}
 .table-scroll-hint{display:block;margin:0 0 7px;padding:6px 9px;border:1px dashed #b8c7da;background:#f3f6fa;color:#45566c;font:700 9px/1.35 "Segoe UI",sans-serif;letter-spacing:.03em;text-transform:uppercase}
 .kpi-table{min-width:680px;table-layout:fixed;font-size:9.5px}
 .kpi-table th,.kpi-table td{padding:7px 6px;overflow-wrap:normal}
 .kpi-table th{height:auto;font-size:8px}
 .metric-value{font-size:13px}
 .report-table{font-size:9.5px;min-width:820px;table-layout:fixed}
 .report-table th,.report-table td{padding:5px 4px;overflow-wrap:normal}
 .report-table th{font-size:7.5px;padding:5px 4px}
 .report-table th[scope="row"]{font-size:9.5px}
 .report-table .num{white-space:nowrap}
 .report-table tr{break-inside:avoid}
 .toolbar{margin:12px 12px 0;flex-wrap:wrap}
}
@media print{
 @page{size:A4 portrait;margin:12mm 11mm}
 @page reports{size:A4 landscape;margin:8mm 10mm}
 #review-page-3{page:reports}
 html,body{background:#fff!important}
 body{font-size:9.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .toolbar{display:none!important}
 .sheet{width:auto;max-width:none;margin:0;border:0;box-shadow:none;padding:0 0 8mm;break-after:page}
 .sheet:last-of-type{break-after:auto}
 .sheet::after{display:none}
 h1{font-size:20pt}.brandsub,.deck,.doc-kind{font-size:8pt}
 .identity{font-size:8pt}.identity th,.identity td{padding:5px 7px}
 .band{font-size:8pt;padding:7px 9px}.expect{font-size:8.5pt;padding:8px 9px}
 .section-head h2{font-size:12pt}.section-head p{font-size:7.5pt}
 .period-grid{gap:8px}.period-card{break-inside:avoid}
 .kpi-table{min-width:0;font-size:7.2pt}.kpi-table th{height:auto;font-size:6.8pt;padding:5px 4px}.kpi-table td{padding:5px 4px}
 .metric-value{font-size:9pt}.metric-foot{gap:3px}
 .qual-grid{gap:7px}.qual-card{padding:7px 9px}.qual-card h3{font-size:7.5pt}.qual-card ul{font-size:8pt;line-height:1.35}
 .rating-block{margin:9px 0}.rating-box{padding:7px 9px}.statement{font-size:8pt;padding:8px 10px;margin:9px 0}
 .sig-table{font-size:8pt;margin-top:10px}.sig-table th,.sig-table td{padding:6px 7px;height:30px}
 .reports-head h2{font-size:14pt}.reports-head p{font-size:7.5pt}
 #review-page-3 .page3-kicker{display:block;margin:0 0 8px;color:var(--gold);font-size:7pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
 .report-kpis{gap:5px;margin-bottom:8px}.report-kpis div{padding:5px 6px}.report-kpis b{font-size:10pt}.report-kpis span{font-size:6.5pt}
 .report-section{margin-top:5px}
 #review-page-3 .brandline{display:none}
 #review-page-3 .deck{display:none}
 #review-page-3 .report-table caption{display:none}
 .report-table{min-width:0;font-size:6.4pt;table-layout:fixed}.report-table th{position:static;font-size:5.8pt;padding:1px 2px;line-height:1.0}.report-table td{padding:0 2px;line-height:1.0}
 .report-table th[scope="row"]{font-size:6.8pt}
 .report-table thead{display:table-header-group}
 .report-table tr{break-inside:avoid}
 .report-source{font-size:6pt;padding:4px 6px;margin-top:5px}
 .pagefoot{margin-top:10px;padding-top:5px;font-size:7pt}
 .report-source{display:none}
 #review-page-3 .pagefoot{display:none}
 #review-page-3 .report-kpis{display:none}
 #review-page-3{padding-bottom:0}
}
</style>
"""
    login_summary = (
        f'<div class="report-kpis">'
        f'<div><b>{len(login)}</b><span>Days recorded</span></div>'
        f'<div><b>{duration(total_worked)}</b><span>Total worked</span></div>'
        f'<div><b>{duration(total_worked / len(login))}</b><span>Average day</span></div>'
        f'<div><b>{extended}</b><span>Extended shifts</span></div>'
        f'</div>'
    )
    doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(e['name'])} — {esc(d['document']['reviewPeriod'])} Performance Review</title>
<style>{css}</style>
</head>
<body>
<div class="toolbar">
  <div><strong>Performance record</strong> · Prepared {esc(d['document']['prepared'])} · Fictional demo</div>
  <div class="actions"><span>Page 3 holds the sample reports</span><button class="print-btn" type="button" onclick="window.print()">Print / save PDF</button></div>
</div>

<main>
<section class="sheet" id="review-page-1" aria-labelledby="review-title">
  <div class="brandline">
    <div><div class="brandmark">Sample Company</div><div class="brandsub">Fictional demo review document</div></div>
    <div class="doc-kind"><strong>{esc(d['document']['reviewType'])}</strong>{esc(d['document']['reviewPeriod'])} · Performance record</div>
  </div>
  <h1 id="review-title">{esc(d['document']['title'])}</h1>
  <p class="deck">A concise record of performance, coaching and agreed next steps for {esc(e['name'])}.</p>

  <table class="identity">
    <caption class="sr-only">Employee and review details</caption>
    <tbody>
      <tr><th scope="row">Agent name</th><td>{esc(e['name'])}</td><th scope="row">Job title</th><td>{esc(e['jobTitle'])}</td></tr>
      <tr><th scope="row">Department</th><td>{esc(e['department'])}</td><th scope="row">Manager / supervisor</th><td>{esc(e['manager'])}</td></tr>
      <tr><th scope="row">Senior manager</th><td>{esc(e['seniorManager'])}</td><th scope="row">Reviewer</th><td>{esc(e['reviewer'])}</td></tr>
      <tr><th scope="row">Review date</th><td>{esc(pretty_date(d['document']['prepared']))}</td><th scope="row">Review period</th><td>{esc(d['document']['reviewPeriod'])}</td></tr>
    </tbody>
  </table>

  <div class="band"><span>01</span>Subject / driving factor: {esc(d['subject'])}</div>
  <div class="expect"><strong>Summary of expectations.</strong> {esc(d['expectations'])}</div>

  <div class="section-head"><h2>Performance scorecard</h2><p>Monthly results by measure. Ratings: EE exceeds, ME meets, BE below expectations.</p></div>
  <div class="period-grid">
    <div class="period-card">
      <div class="period-top"><span class="label">{esc(d['kpis']['lastMonth']['label'])}</span><strong>{esc(d['kpis']['lastMonth']['period'])}</strong></div>
      {kpi_table(d['kpis']['lastMonth'])}
    </div>
    <div class="period-card">
      <div class="period-top"><span class="label">{esc(d['kpis']['thisMonth']['label'])}</span><strong>{esc(d['kpis']['thisMonth']['period'])}</strong></div>
      {kpi_table(d['kpis']['thisMonth'])}
    </div>
  </div>
  <div class="legend"><span>{chip('EE')} Exceeds expectations</span><span>{chip('ME')} Meets expectations</span><span>{chip('BE')} Below expectations</span><span>Trend: ↑ improving · → steady · ↓ needs attention</span></div>
  <div class="summary-strip"><div><b>{ee_count}</b><span>Exceeds</span></div><div><b>{me_count}</b><span>Meets</span></div><div><b>{be_count}</b><span>Below</span></div></div>

  <div class="pagefoot"><span><strong>{esc(e['name'])}</strong> · {esc(d['document']['reviewPeriod'])}</span><span>Page 1 of 3 · Fictional demo record</span></div>
</section>

<section class="sheet" id="review-page-2" aria-labelledby="coaching-title">
  <div class="brandline">
    <div><div class="brandmark">Sample Company</div><div class="brandsub">Fictional demo review document</div></div>
    <div class="doc-kind"><strong>Coaching record</strong>{esc(e['name'])} · {esc(d['document']['reviewPeriod'])}</div>
  </div>
  <h2 class="sheet-title" id="coaching-title">Coaching, commitments and sign-off</h2>
  <p class="deck">The actions below are the agreed focus for the next review cycle.</p>

  <div class="section-head"><h2>Performance conversation</h2><p>Observed opportunities and the agreed action plan.</p></div>
  <div class="qual-grid">
    {qual_card('Opportunities last month', d['opportunitiesLastMonth'])}
    {qual_card('Opportunities this month', d['opportunitiesThisMonth'])}
    {qual_card('Ongoing opportunities', d['ongoingOpportunities'])}
    {qual_card('SMART action plan', d['smartActionPlan'])}
    {qual_card('Best practices & tips', d['bestPractices'])}
    {qual_card('EOM employee voice / commitment', [d['employeeVoice']])}
  </div>

  <div class="rating-block">
    <div class="rating-box"><span>Overall rating</span><strong>{chip(d['ratings']['overall']) if d['ratings']['overall'] else '<span class="unrated">—</span>'} {esc(rating_sentence(d['ratings']['overall']))}</strong></div>
    <div class="rating-box"><span>Attendance rating</span><strong>{chip(d['ratings']['attendance']) if d['ratings']['attendance'] else '<span class="unrated">—</span>'} {esc(rating_sentence(d['ratings']['attendance']))}</strong></div>
  </div>

  <div class="statement"><strong>Statement of understanding.</strong> {esc(d['statement'])}</div>

  <table class="sig-table">
    <caption class="sr-only">Signature and date record</caption>
    <tbody>
      <tr><th scope="row">Employee signature</th><td class="sig"></td><th scope="row">Date</th><td class="date"></td></tr>
      <tr><th scope="row">Manager signature</th><td class="sig"></td><th scope="row">Date</th><td class="date"></td></tr>
      <tr><th scope="row">Witness signature</th><td class="sig"></td><th scope="row">Date</th><td class="date"></td></tr>
    </tbody>
  </table>

  <div class="pagefoot"><span><strong>{esc(e['name'])}</strong> · {esc(d['document']['reviewPeriod'])}</span><span>Page 2 of 3 · Fictional demo record</span></div>
</section>

<section class="sheet" id="review-page-3" aria-labelledby="reports-title">
  <div class="brandline">
    <div><div class="brandmark">Sample Company</div><div class="brandsub">Fictional demo review document</div></div>
    <div class="doc-kind"><strong>Page 3</strong>Dataverse reporting tables</div>
  </div>
  <p class="page3-kicker">Page 3 · Dataverse reporting tables</p>
  <h2 class="sheet-title" id="reports-title">Supporting sample reports</h2>
  <p class="deck">The two source tables below sit at the bottom of the review. They are reference data for the review period, not review narrative.</p>

  <div class="reports-head"><h2>October 2026 activity</h2><p>{esc(e['name'])} · {esc(e['department'])} · Reports to {esc(login[0]['reportsTo'])}</p></div>
  {login_summary}
  <div class="report-section">
    <div class="report-section-head"><h3>Login / Logout report</h3><span class="rows">{len(login)} rows</span></div>
    {login_table(login)}
  </div>
  <div class="report-section">
    <div class="report-section-head"><h3>Avaya report</h3><span class="rows">{len(avaya)} rows</span></div>
    {avaya_table(avaya)}
  </div>

  <div class="report-kpis" style="margin-top:16px">
    <div><b>{money(acd_total)}</b><span>ACD calls</span></div>
    <div><b>{avg_acd}</b><span>Average ACD time</span></div>
    <div><b>{duration(aux_total)}</b><span>AUX time</span></div>
    <div><b>{money(ext_total)}</b><span>External out calls</span></div>
  </div>
  <p class="report-source"><strong>Source:</strong> Dataverse reporting tables for the selected employee and review month. This page is part of the review printout; it does not change the performance rating. Staffed time total: {duration(staffed)}.</p>

  <div class="pagefoot"><span><strong>{esc(e['name'])}</strong> · {esc(d['document']['reviewPeriod'])}</span><span>Page 3 of 3 · Fictional demo record</span></div>
</section>
</main>
</body>
</html>
"""
    HTML_OUT.write_text(doc, encoding="utf-8")
    print("wrote", HTML_OUT, HTML_OUT.stat().st_size)


# ----------------------------- DOCX ---------------------------------
def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell(cell, text, size=9, bold=False, color=INK, align=None, italic=False):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    if align is not None:
        p.alignment = align
    run = p.add_run(str(text))
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.name = "Aptos"
    run.font.color.rgb = RGBColor.from_string(color)


def table_borders(table, color=LINE, size=4):
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        edge = OxmlElement(f"w:{side}")
        edge.set(qn("w:val"), "single")
        edge.set(qn("w:sz"), str(size))
        edge.set(qn("w:space"), "0")
        edge.set(qn("w:color"), color)
        borders.append(edge)
    tbl_pr.append(borders)


def cell_margins(table, top=55, start=70, bottom=55, end=70):
    tbl_pr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for name, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = OxmlElement(f"w:{name}")
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")
        mar.append(node)
    tbl_pr.append(mar)


def repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def cant_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    node = OxmlElement("w:cantSplit")
    node.set(qn("w:val"), "true")
    tr_pr.append(node)


def widths(table, values):
    for row in table.rows:
        for index, value in enumerate(values):
            row.cells[index].width = Inches(value)


def add_heading(doc, text, kicker=None):
    if kicker:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(1)
        r = p.add_run(kicker.upper())
        r.font.size = Pt(6.2)
        r.bold = True
        r.font.color.rgb = RGBColor.from_string(GOLD)
        r.font.name = "Aptos"
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(text)
    r.font.size = Pt(12)
    r.bold = True
    r.font.name = "Georgia"
    r.font.color.rgb = RGBColor.from_string(NAVY)


def add_band(doc, kicker, text):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table, "34577D", 2)
    cell = table.rows[0].cells[0]
    shade(cell, NAVY)
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(f"{kicker}  {text.upper()}")
    r.font.size = Pt(7)
    r.bold = True
    r.font.color.rgb = RGBColor.from_string("FFFFFF")
    r.font.name = "Aptos"


def add_spacer(doc, points=5):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.add_run("").font.size = Pt(points)


def add_kpi_table(doc, period):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(f"{period['label'].upper()} — {period['period'].upper()}")
    r.font.size = Pt(7)
    r.bold = True
    r.font.color.rgb = RGBColor.from_string(NAVY_2)
    r.font.name = "Aptos"
    table = doc.add_table(rows=2, cols=8)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table, "B8C4D4", 4)
    cell_margins(table, 26, 35, 26, 35)
    for i, value in enumerate(period["values"]):
        h = table.rows[0].cells[i]
        shade(h, NAVY)
        set_cell(h, value["name"], size=5.8, bold=True, color="FFFFFF")
        c = table.rows[1].cells[i]
        shade(c, "FFFFFF")
        c.text = ""
        p2 = c.paragraphs[0]
        p2.paragraph_format.space_after = Pt(0)
        run = p2.add_run(value["value"])
        run.bold = True
        run.font.size = Pt(7.3)
        run.font.name = "Aptos"
        run.font.color.rgb = RGBColor.from_string(INK)
        p3 = c.add_paragraph()
        p3.paragraph_format.space_before = Pt(2)
        p3.paragraph_format.space_after = Pt(0)
        code = value["rating"]
        trend = value.get("trend", "flat")
        arrow_run = p3.add_run(arrow(trend))
        arrow_run.font.size = Pt(6.2)
        arrow_run.bold = True
        arrow_run.font.name = "Aptos"
        arrow_color = {"up": GREEN_TX, "down": RED_TX, "flat": "98711E"}.get(trend, "98711E")
        arrow_run.font.color.rgb = RGBColor.from_string(arrow_color)
        run2 = p3.add_run(f"  {code}")
        run2.font.size = Pt(6.2)
        run2.bold = True
        run2.font.name = "Aptos"
        color = {"EE": GREEN_TX, "ME": AMBER_TX, "BE": RED_TX}.get(code, INK)
        run2.font.color.rgb = RGBColor.from_string(color)
        if code in {"EE", "ME", "BE"}:
            shade(c, {"EE": "F1FAF4", "ME": "FFF9E9", "BE": "FDF2F2"}.get(code, "FFFFFF"))
    widths(table, [0.86] * 8)
    for row in table.rows:
        cant_split(row)
    repeat_header(table.rows[0])


def add_qual_table(doc, title, items):
    table = doc.add_table(rows=2, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table, "C9D4E2", 4)
    cell_margins(table, 18, 45, 18, 45)
    head = table.rows[0].cells[0]
    shade(head, "E9F0F8")
    set_cell(head, title.upper(), size=6.2, bold=True, color=NAVY)
    body = table.rows[1].cells[0]
    body.text = ""
    for index, item in enumerate(items):
        p = body.paragraphs[0] if index == 0 else body.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0.5)
        p.style = doc.styles["List Bullet"]
        r = p.add_run(str(item))
        r.font.size = Pt(7.1)
        r.font.name = "Aptos"
        r.font.color.rgb = RGBColor.from_string("33465B")
    add_spacer(doc, 1.5)


def add_report_table(doc, title, rows, columns, keys, spacer=1.2):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(title.upper())
    r.font.size = Pt(7.5)
    r.bold = True
    r.font.color.rgb = RGBColor.from_string(NAVY)
    r.font.name = "Aptos"
    table = doc.add_table(rows=len(rows) + 1, cols=len(columns))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table, "B8C4D4", 3)
    cell_margins(table, 8, 30, 8, 30)
    for i, name in enumerate(columns):
        h = table.rows[0].cells[i]
        shade(h, NAVY)
        set_cell(h, name, size=5.6, bold=True, color="FFFFFF")
    repeat_header(table.rows[0])
    for r_index, row in enumerate(rows, start=1):
        for c_index, key in enumerate(keys):
            c = table.rows[r_index].cells[c_index]
            value = row.get(key, "")
            if key == "agent":
                value = display_agent(value)
            set_cell(c, value, size=6.0, color="33465B")
            if r_index % 2 == 0:
                shade(c, "F3F6FA")
        cant_split(table.rows[r_index])
    widths(table, [0.85, 1.15, 0.82, 0.86, 0.9, 1.12, 0.94, 1.34, 1.1, 0.9][: len(columns)])
    add_spacer(doc, spacer)


def add_footer(doc):
    section = doc.sections[0]
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(f"{DATA['employee']['name']} · {DATA['document']['reviewPeriod']} · Fictional demo record · Page ")
    r.font.size = Pt(7)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    p._p.append(fld)
    r2 = p.add_run(" of ")
    r2.font.size = Pt(7)
    r2.font.color.rgb = RGBColor.from_string(MUTED)
    fld2 = OxmlElement("w:fldSimple")
    fld2.set(qn("w:instr"), "NUMPAGES")
    p._p.append(fld2)


def build_docx():
    d = DATA
    e = d["employee"]
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.35)
    section.bottom_margin = Inches(0.35)
    section.left_margin = Inches(0.45)
    section.right_margin = Inches(0.45)
    add_footer(doc)

    # Document header
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("SAMPLE COMPANY")
    r.font.size = Pt(7)
    r.bold = True
    r.font.name = "Aptos"
    r.font.color.rgb = RGBColor.from_string(GOLD)
    p2 = doc.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run("Fictional demo review document")
    r2.font.size = Pt(7)
    r2.font.color.rgb = RGBColor.from_string(MUTED)
    r2.font.name = "Aptos"
    p3 = doc.add_paragraph()
    p3.paragraph_format.space_before = Pt(4)
    p3.paragraph_format.space_after = Pt(3)
    r3 = p3.add_run(d["document"]["title"])
    r3.font.size = Pt(15)
    r3.bold = True
    r3.font.name = "Georgia"
    r3.font.color.rgb = RGBColor.from_string(NAVY)
    p4 = doc.add_paragraph()
    p4.paragraph_format.space_after = Pt(3)
    r4 = p4.add_run(f"{e['name']} · {d['document']['reviewType']} · {d['document']['reviewPeriod']}")
    r4.font.size = Pt(7)
    r4.font.color.rgb = RGBColor.from_string(MUTED)
    r4.font.name = "Aptos"

    # Identity table
    identity = doc.add_table(rows=4, cols=4)
    identity.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(identity)
    cell_margins(identity, 25, 50, 25, 50)
    pairs = [
        ("AGENT NAME", e["name"], "JOB TITLE", e["jobTitle"]),
        ("DEPARTMENT", e["department"], "MANAGER / SUPERVISOR", e["manager"]),
        ("SENIOR MANAGER", e["seniorManager"], "REVIEWER", e["reviewer"]),
        ("REVIEW DATE", pretty_date(d["document"]["prepared"]), "REVIEW PERIOD", d["document"]["reviewPeriod"]),
    ]
    for row, values in zip(identity.rows, pairs):
        for i, value in enumerate(values):
            c = row.cells[i]
            if i in (0, 2):
                shade(c, "F3F6FA")
                set_cell(c, value, size=6, bold=True, color="4B5E76")
            else:
                set_cell(c, value, size=7.5, bold=True, color="202F41")
        cant_split(row)
    widths(identity, [1.05, 2.2, 1.05, 2.2])

    add_spacer(doc, 2)
    add_band(doc, "01", f"Subject / driving factor: {d['subject']}")
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table)
    cell_margins(table, 30, 50, 30, 50)
    c = table.rows[0].cells[0]
    shade(c, PALE)
    set_cell(c, f"Summary of expectations.  {d['expectations']}", size=7.2, color="3E5066")
    add_spacer(doc, 2)

    add_heading(doc, "Performance scorecard")
    add_kpi_table(doc, d["kpis"]["lastMonth"])
    add_kpi_table(doc, d["kpis"]["thisMonth"])
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("Ratings: EE exceeds expectations · ME meets expectations · BE below expectations. Trend: ↑ improving · → steady · ↓ needs attention.")
    r.font.size = Pt(7)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    r.font.name = "Aptos"

    add_spacer(doc, 3)
    add_heading(doc, "Coaching, commitments and sign-off", "Performance conversation")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run("The actions below are the agreed focus for the next review cycle.")
    r.font.size = Pt(7)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    r.font.name = "Aptos"
    add_qual_table(doc, "Opportunities last month", d["opportunitiesLastMonth"])
    add_qual_table(doc, "Opportunities this month", d["opportunitiesThisMonth"])
    add_qual_table(doc, "Ongoing opportunities", d["ongoingOpportunities"])
    add_qual_table(doc, "SMART action plan", d["smartActionPlan"])
    add_qual_table(doc, "Best practices & tips", d["bestPractices"])
    add_qual_table(doc, "EOM employee voice / commitment", [d["employeeVoice"]])

    # ratings
    rating_table = doc.add_table(rows=1, cols=2)
    rating_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(rating_table)
    cell_margins(rating_table)
    for i, (label, code) in enumerate([("OVERALL RATING", d["ratings"]["overall"]), ("ATTENDANCE RATING", d["ratings"]["attendance"])]):
        c = rating_table.rows[0].cells[i]
        shade(c, PALE)
        c.text = ""
        p = c.paragraphs[0]
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(label)
        r.font.size = Pt(6)
        r.bold = True
        r.font.color.rgb = RGBColor.from_string(MUTED)
        p2 = c.add_paragraph()
        p2.paragraph_format.space_after = Pt(0)
        r2 = p2.add_run(f"{code} — {rating(code)} expectations" if code else "—  Not rated in this demo")
        r2.font.size = Pt(9)
        r2.bold = True
        r2.font.name = "Georgia"
        r2.font.color.rgb = RGBColor.from_string(NAVY)
    add_spacer(doc, 4)

    statement = doc.add_table(rows=1, cols=1)
    statement.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(statement)
    cell_margins(statement)
    c = statement.rows[0].cells[0]
    shade(c, "FBFCFE")
    set_cell(c, f"Statement of understanding.  {d['statement']}", size=7.2, color="3F5064")

    add_spacer(doc, 1.5)
    sig = doc.add_table(rows=3, cols=4)
    sig.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(sig)
    cell_margins(sig)
    for row, label in zip(sig.rows, ["Employee signature", "Manager signature", "Witness signature"]):
        set_cell(row.cells[0], label.upper(), size=6, bold=True, color="4B5E76")
        shade(row.cells[0], PALE)
        set_cell(row.cells[1], "", size=7)
        set_cell(row.cells[2], "DATE", size=6, bold=True, color="4B5E76")
        shade(row.cells[2], PALE)
        set_cell(row.cells[3], "", size=7)
        cant_split(row)
    widths(sig, [1.45, 3.1, 0.7, 1.2])

    report_section = doc.add_section(WD_SECTION.NEW_PAGE)
    report_section.orientation = WD_ORIENT.LANDSCAPE
    report_section.page_width = Inches(11)
    report_section.page_height = Inches(8.5)
    report_section.top_margin = Inches(0.35)
    report_section.bottom_margin = Inches(0.35)
    report_section.left_margin = Inches(0.35)
    report_section.right_margin = Inches(0.35)
    add_heading(doc, "Supporting sample reports", "Page 3 · Reference data")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(f"{e['name']} · {e['department']} · October 2026. These tables are the reporting data for the review period, not review narrative.")
    r.font.size = Pt(8)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    r.font.name = "Aptos"
    login_columns = ["Date", "Agent", "Login", "Logout", "Hours", "Scheduled shift", "Shift", "Break selection", "Reports to"]
    login_keys = ["date", "agent", "login", "logout", "hours", "scheduled", "shiftType", "break", "reportsTo"]
    add_report_table(doc, f"Login / Logout report ({len(d['reports']['login'])} rows)", d["reports"]["login"], login_columns, login_keys)
    avaya_columns = ["Date", "Agent", "ACD calls", "ACD time", "AUX time", "Available", "Staffed", "Ext in", "Ext out"]
    avaya_keys = ["date", "agent", "acdCalls", "acdTime", "auxTime", "availableTime", "staffedTime", "extIn", "extOut"]
    add_report_table(doc, f"Avaya report ({len(d['reports']['avaya'])} rows)", d["reports"]["avaya"], avaya_columns, avaya_keys, spacer=0.2)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(1)
    r = p.add_run("Source: fictional sample tables for a made-up employee and review month. These tables are included in the review printout and do not change the performance rating.")
    r.font.size = Pt(6.5)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    r.font.name = "Aptos"

    doc.core_properties.title = f"{e['name']} — {d['document']['reviewPeriod']} Performance Review"
    doc.core_properties.author = "Performance Review Portal"
    doc.core_properties.subject = d["document"]["reviewType"]
    doc.save(str(DOCX_OUT))
    print("wrote", DOCX_OUT, DOCX_OUT.stat().st_size)


if __name__ == "__main__":
    build_html()
    build_docx()
