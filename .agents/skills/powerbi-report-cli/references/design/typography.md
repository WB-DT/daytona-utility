# Typography for Data

## Contents

- [Core Principles](#core-principles)
- [Type Ramp](#type-ramp)
- [Tone / Signature Overrides](#tone--signature-overrides)
- [Font Family Guidance](#font-family-guidance)
  - [Custom font fallback caveat](#custom-font-fallback-caveat)
- [Tabular Numerals & Number Formatting](#tabular-numerals--number-formatting)
- [Density & Readability](#density--readability)
- [Power BI Formatting Keys](#power-bi-formatting-keys)
- [Archetype Calibration](#archetype-calibration)
- [Number Format Decision Table](#number-format-decision-table)
- [Alignment Rules](#alignment-rules)


## Core Principles

1. **Sans-serif for screens** — Segoe UI = PBI default; clean at small sizes.
2. **3–4 tiers max** — more = noise, not hierarchy.
3. **Data-ink > label-ink** — numbers + chart marks dominate; text supports, never competes.
4. **Align numbers when comparison matters** — tabular-looking digits or right alignment for KPI rows, tables, axes, labels where magnitudes compared.
5. **Consistency across pages** — same role = same size, weight, color everywhere.
6. **WCAG floors** — 9pt normal min for visible text; 8pt only non-critical captions/footnotes w/ strong contrast. 4.5:1 contrast on background.
7. **Weight before size** — differentiate tiers by weight first; size up only if weight insufficient.

---

## Type Ramp

6 tiers = *conceptual roles* (not theme keys). Power BI primary `textClasses`: `callout`, `title`, `header`, `label`; secondary classes derive from them. Visual titles use documented secondary class `largeTitle` (derives from `title`). `body-lg`, `body`, `caption` = sizing conventions applied inline via `fontSize` overrides; NOT theme keys.

| Tier | Role | Size (pt) | Weight | Line Height | Use | Theme key |
|---|---|---|---|---|---|---|
| **H1** | Page title | 20 | SemiBold 600 | 1.2× | Report header, page banner | `textClasses.title` |
| **H2** | Visual title | 14 | SemiBold 600 | 1.2× | Chart + table titles | `textClasses.largeTitle` |
| **H3** | KPI value | 28–36 | Bold 700 | 1.0× | Card callout numbers | `textClasses.callout` |
| **body-lg** | KPI label | 11 | Regular 400 | 1.3× | Card subtitle, section label | (none — set inline) |
| **body** | Axis, legend, labels | 9–10 | Regular 400 | 1.3× | Default body text in visuals | `textClasses.label` |
| **caption** | Footnote, timestamp | 8–9 | Regular 400 | 1.3× | Below visual, page footer | (none — set inline) |

**Scaling rule**: each step ≈ 1.25–1.5× previous. Never > 4 distinct sizes per page.

---

## Tone / Signature Overrides

Ramp = baseline. Tone/signature may override when identity depends on typography; override must be explicit in `Design Brief:` + authorable in Power BI.

| Override | Allowed scope | Guardrail |
|---|---|---|
| Serif display typography | Page titles, section headers, narrative annotations | No serif for axis labels, data labels, matrix cells, dense numeric text |
| Oversized editorial/display titles | H1/page banner or one hero text element | 28–48pt = tone-driven exception, not default ramp |
| Monospace/tabular number treatment | KPI values, comparison tables, aligned numeric labels | Only where alignment helps reading; body text monospace only if that is signature |
| All-caps headings | Page title, section label, short chip text | Never all-caps body copy, table values, long chart titles |
| Caption-style annotations | Subtitles/annotations under visuals | 8–9pt only if non-critical + high contrast; else 9–10pt |

Power BI doesn't expose every CSS typography control. Tabular-figure features, letter-spacing, optical sizing = design intent; `authoring` mode picks closest PBIR-authorable implementation.

---

## Font Family Guidance

Safest default: Segoe UI — ships w/ platform, consistent across Desktop / Service / mobile / embedded, wide glyph coverage. Baseline unless brand reqs or design identity justify display font.

| Scenario | Font | Reason |
|---|---|---|
| Default — all text | Segoe UI | PBI native; good hinting; wide glyph coverage |
| Brand alternative | Brand sans-serif | Only if brand standard mandates; test at 9pt |
| Tight tabular columns | Segoe UI (or any tabular-numeral monospace fallback) | No serif — serifs collide in narrow cells |
| Monospace fallback | Consolas, Cascadia Code | Only if normal font digits don't align reliably |

### Custom font fallback caveat

Custom fonts may render differently across Desktop, Service, Mobile, embedded. Provide fallback chain e.g. `'BrandName, "Segoe UI", sans-serif'`; mission-critical reports → prefer Segoe UI (avoid silent substitution).

**Never** decorative/serif fonts for axis labels, data labels, matrix cells.

---

## Tabular Numerals & Number Formatting

| Rule | Example | Why |
|---|---|---|
| Tabular-looking or right-aligned numbers | `1,234` aligns with `9,876` | Columns scan vertically |
| Decimal-align currency | `$1,234.56` / `$  987.00` | Right-align, consistent decimals |
| Thousands separators | `1,234,567` not `1234567` | Readability for 5+ digits |
| Unit abbreviations | `$1.2M` not `$1,200,000` | Cards + axes; full precision in tooltips |
| Negative format | `(1,234)` or `−1,234` | Parentheses finance; minus sign general |
| Percentage decimals | `12.3%` (1 decimal) | 0 decimals if ≥10%; 1 if <10% |
| Date axis labels | `Jan`, `Feb` or `Q1 '24` | Abbreviate; full dates only in detail tables |

---

## Density & Readability

| Guideline | Rule |
|---|---|
| **Axis label truncation** | Ellipsis (`…`) when label exceeds width; full text in tooltip |
| **Tick density** | 5–8 ticks per axis; more clutters, fewer loses reference |
| **In-chart labels vs legend** | Direct labels when ≤4 series; legend when >4 |
| **Minimum legible size** | 9pt preferred; 8pt only non-critical captions/footnotes w/ strong contrast |
| **Line spacing in cards** | KPI value ↔ label ≥4px vertical gap |
| **Matrix row height** | Min 20px/row for touch; 16px dense desktop |
| **Text wrapping** | No wrap in axis labels + card values; wrap only in text boxes |

---

## Power BI Formatting Keys

| Element | Key Path | Default |
|---|---|---|
| Visual title text | `title.fontSize` | 12 |
| Visual title weight | `title.bold` | true |
| Axis labels | `categoryAxis.fontSize` / `valueAxis.fontSize` | 10 |
| Data labels | `labels.fontSize` | 9 |
| Legend text | `legend.fontSize` | 9 |
| Card callout value | `calloutValue.fontSize` | 27 |
| Card category label | `categoryLabel.fontSize` | 12 |
| Table header | `columnHeaders.fontSize` | 10 |
| Table values | `values.fontSize` | 9 |
| Slicer header | `header.fontSize` | 10 |
| Slicer items | `items.fontSize` | 10 |
| Tooltip text | `default.fontSize` (tooltip visual) | 10 |

---

## Archetype Calibration

| Archetype | H1 | H2 | H3 (KPI) | body | Notes |
|---|---|---|---|---|---|
| **Executive** | 20pt SemiBold | 14pt SemiBold | 36pt Bold | 10pt | Large KPI callouts; minimal body text |
| **Operational** | 16pt SemiBold | 12pt SemiBold | 28pt Bold | 9pt | Dense; scan speed first |
| **Analytical** | 16pt SemiBold | 12pt SemiBold | — | 9pt | No hero KPIs; axis labels matter most |
| **Narrative** | 20pt SemiBold | 14pt SemiBold | 28pt Bold | 11pt | More body text; slightly larger for reading |
| **Comparative** | 16pt SemiBold | 12pt SemiBold | — | 9pt | Uniform sizing for fair comparison |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## Number Format Decision Table

| Data Type | Format | Example | When |
|---|---|---|---|
| Currency (large) | `$#.#M` / `$#.#B` | `$4.2M` | Cards, axes, tooltips for millions+ |
| Currency (exact) | `$#,##0.00` | `$1,234.56` | Tables, detail views |
| Percentage (large) | `#%` | `12%` | Cards, data labels when ≥1% |
| Percentage (small) | `#.#%` | `0.3%` | Precision matters, values <1% |
| Integer count | `#,##0` | `1,234` | Row counts, units sold |
| Decimal measure | `#,##0.0` | `98.7` | Scores, rates, indices |
| Date (axis) | `MMM 'YY` | `Jan '24` | Time axis labels |
| Date (detail) | `DD MMM YYYY` | `15 Jan 2024` | Table columns, tooltips |
| Duration | `#h #m` or `#.# hrs` | `2h 15m` | Time-based measures |

---

## Alignment Rules

| Element | Horizontal Alignment | Vertical Alignment |
|---|---|---|
| Visual titles | Left | Top |
| Numbers in tables | Right | Center |
| Text in tables | Left | Center |
| Card KPI values | Center or Left | Center |
| Card labels | Center or Left (match value) | Below value |
| Axis labels | Auto (axis-aligned) | Auto |
| Data labels | Centered on mark or end-aligned | Auto |
| Page titles | Left | Top |
| Footnotes | Left | Bottom |

**Rule**: numbers always right-align (decimal points stack); text always left-aligns.
