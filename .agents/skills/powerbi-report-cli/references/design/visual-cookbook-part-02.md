# Visual Design Cookbook - Part 2

## Contents

  - [Slicers](#slicers)
  - [Temporal slicer decision matrix](#temporal-slicer-decision-matrix)
  - [Textbox (page titles, annotations)](#textbox-page-titles-annotations)
  - [Shape (`shape`)](#shape-shape)
  - [Scatter (`scatterChart`)](#scatter-scatterchart)
  - [Waterfall (`waterfallChart`)](#waterfall-waterfallchart)
  - [Treemap (`treemap`)](#treemap-treemap)
  - [Conditional Formatting — MANDATORY](#conditional-formatting--mandatory)


Continuation of `visual-cookbook.md`. Open directly from skill reference index.

### Slicers

Max 2-3 slicers per page. Pick dimensions controlling most visuals (3 charts use Weight Class + 2 use Year → those). Avoid slicing by same field as chart's category axis.

**Type selection:**

| Data | Type | `visualType` |
|------|------|-------------|
| Categorical ≤10 values | Button/tile | `advancedSlicerVisual` |
| Categorical 10-50 | List | `listSlicer` |
| Categorical >50 | Dropdown | `slicer` (mode: Dropdown) |
| Annual or period selector | Dropdown or tile | `slicer` (mode: Dropdown) or `advancedSlicerVisual` |
| True date range | Date picker | `slicer` (mode: Between) |
| Hierarchy | Tree | `listSlicer` |

### Temporal slicer decision matrix

Pick slicer from page question + data grain, not mere presence of full-date column.

| Signal | Recommended slicer | Rationale |
|---|---|---|
| Executive page, annual grain, ≤10 years | Year dropdown or year tile | Compact, reliable, scan-first |
| Compare discrete periods (e.g., 2020 vs 2023) | Year/month dropdown w/ multi-select | `Between` implies continuous ranges, not discrete comparisons |
| Month/quarter reporting w/ 12-36 periods | Period dropdown or relative date | Compact header, exposes current period |
| Analyst needs arbitrary day/month range exploration | Full-date `Between` | Range selection is task |
| Date column is integer/text key or didn't render as date picker | Dropdown on Year/Period | `Between` needs renderable Date/DateTime field |
| Many dates, no need for arbitrary ranges | Relative date or period dropdown | Avoids oversized controls for low-value precision |

**Placement** (by slicer count — see `references/design/layout.md`):

| Count | Position | Layout impact |
|---|---|---|
| 1–3 | Inline w/ title row (right side) | No width penalty — full chart width |
| 4+ | Vertical filter rail (200–240px left) | F-pattern, justified when slicers fill column |

Never vertical rail for ≤3 slicers — wastes 70%+ column height, narrows all content. Never slicers in top-left corner (page title's).

#### Dropdown Slicer (`slicer`, mode: Dropdown)

Default: compact, searchable, any cardinality.

**Sizing** (proportional to canvas):
- Height: follow `authoring` mode slicer sizing guidance exactly; default dropdown = `60 + top_padding + bottom_padding`, snapped to 8px grid. Never shrink to 48px or 8pt to fit tight layout.
- Width: ~12% page width (≈230px FHD, 160px on 1280×720). ~10% for short labels like "Year" or "Stance".

**Two styling variants:**

| | **Standard (fill)** | **Light (no fill)** |
|---|---|---|
| Background | White `#FFFFFF` | None |
| Border | `#E8E8E8`, radius=8 | `#E8E8E8`, radius=8 |
| Use for | Top strip, inline with cards | Sidebar rail |

Both: border radius=8, color=#E8E8E8 (matches card visuals).

**Theme handles** (via `visualStyles.slicer` in base.json):
- `header`: body-lg font (10pt Semibold), outlineStyle=0 (no header border)
- `items`: body font (9pt Regular), outlineStyle=0, padding=2

**Per-visual must set:**
- `header.text` — display name ("Weight Class" not "weight_class_name")
- `data.mode` — "Dropdown" (or Basic, Between, etc.)
- VCO `background`, `border`, `padding` — fill vs light variant

#### Date Between Slicer (`slicer`, mode: Between)

Temporal filtering only when arbitrary date-range exploration is part of page question AND bound field is renderable Date/DateTime column. Exec dashboards w/ yearly/quarterly grain → compact Year/Period dropdown or tile.

**Sizing**:
- Inline w/ title: w=216; height `60 + top_padding + bottom_padding`, snapped to 8px grid. Dates side-by-side at this width.
- Vertical rail: w=200; height `84 + top_padding + bottom_padding` (dates stack vertically).
- Authoring must use exact slicer sizing formula from `authoring` mode once theme/VCO padding known.

**Styling variants**: same Fill + Light as Dropdown Slicer (table above).

**Theme handles** (via `visualStyles.slicer` in base.json — shared w/ dropdown):
- `header`: 10pt Semibold, outlineStyle=0
- `date`: 9pt font for date picker text

**Per-visual must set:**
- `data.mode` — "Between"
- `header.text` — "Date Range" or similar
- VCO `background`, `border`, `padding` — fill vs light variant

**Prefer Dropdown/Tile over Between when:**
- Executive/scan-first page w/ annual/quarterly grain
- Integer/text year-month key or date picker didn't render
- User expects multi-select (e.g., compare 2020 vs 2023)
- ≤30 distinct values where list is scannable

### Textbox (page titles, annotations)

**When to use**: descriptive titles, section labels, narrative body prose, footnotes.

**Design rules**:
- Page title (H1): 20pt SemiBold, dark navy (#252423), top-left, width ≥600px
- Section dividers: `shape` (rectangle) not textbox — textbox ~24px min height
- Annotations: 10-11pt Regular, near referenced chart element
- Rich text: `paragraphs[].textRuns[]` for inline bold, color, sizing
- Dynamic text: bind to measure for data-driven titles ("Revenue is {[Revenue]} this quarter")
- Footer text: 8-9pt, muted grey (#605E5C), page bottom, source + refresh timestamp

**⚠️ Textbox height — avoid scrollbar**: height too small for font size → scrollbar. Formula:

```text
h_min = max(18, ⌈fontSize_pt × 25/16⌉) + padding_top + padding_bottom
```

| Font Size | Min Height (no padding) | With 8+8 padding |
|-----------|------------------------|------------------|
| 10pt | 18px | 34px |
| 14pt | 22px | 38px |
| 20pt | 32px | 48px |
| 24pt | 38px | 54px |
| 28pt | 44px | 60px |

- Floor 18px regardless of font size
- VCO border adds ZERO px (rendered outside bounds)
- Font family + bold/regular do NOT change threshold
- VCO padding 0 for tightest fit

**PBIR note**: `paragraphs` = native JSON array — never stringify

### Shape (`shape`)

**When to use**: decorative dividers, section backgrounds, annotation arrows, call-out boxes.

**Design rules**:
- Divider line: rectangle, h=2, w=full page width, fill=#E0E0E0 — separates sections
- Section background: rounded rectangle, low-opacity fill (#F5F5F5), z-ordered BEHIND grouped visuals
- Annotation arrow: arrowhead geometry pointing at called-out chart element
- Decorative shapes OK when supporting tone; keep data areas legible
- No 24px min like textboxes → use for thin dividers

**Formatting notes**: shape visual uses `id` selectors (not metadata/scope). `fill`, `outline`, `text`, `shadow`, `glow` MUST have `"selector": { "id": "default" }`. `shape` object (tileShape/geometry) needs NO selector.

### Scatter (`scatterChart`)

**When to use**: relationship between two continuous variables. Correlation, clusters, outliers.

**Design rules**:
- X + Y axes: always labeled w/ measure name + unit
- Bubble size role: sparingly (3rd variable) — area encodes poorly (Stevens' law)
- Data labels: outlier points only (clutter)
- Quadrant reference lines: horizontal + vertical `referenceLine` → performance quadrants
- Color by category: legend for identity, not magnitude
- Play axis: time-lapse animation when date dimension exists

### Waterfall (`waterfallChart`)

**When to use**: sequential additive contribution — how total builds from components. Variance bridges (start → adjustments → end).

**Design rules**:
- Theme sentiment colors: increase (good=#1AAB40), decrease (bad=#D64554)
- Total bar: distinct color (neutral blue #0072B2 or grey)
- Data labels: always on — reader needs exact numbers
- Category labels: name each step clearly
- Connector lines: show (keeps visual bridge)

### Treemap (`treemap`)

**When to use**: part-to-whole w/ >10 categories. NOT comparison (→ bar chart).

**Design rules**:
- 1 grouping level unless hierarchy is the point
- Color: categorical palette, each rectangle distinct
- Data labels: category name + value/percentage inside each rectangle
- Size = magnitude — biggest rectangle = dominant category

### Conditional Formatting — MANDATORY

Use CF when it reinforces page's main comparison, threshold, or exception pattern.

| Technique | Use on | Effect |
|---|---|---|
| **Per-series color** | Bar/column charts | Distinct color per category bar when category identity matters |
| **Threshold color** | KPI cards | Background/font color changes on good/neutral/bad thresholds |
| **Data bars** | Table numeric columns | In-cell horizontal bars show magnitude |
| **Icon sets** | Table status columns | Pass/fail or good/warn/bad status scannable |
| **Color gradient** | Matrix cells, heatmaps | Min→mid→max scale reveals patterns |
| **Highlight + grey** | Any chart | One series accent, rest #BDBDBD — eye to insight |

**"All bars same color" problem**: single-series bars may render every bar same default color. Category contrast matters → specify per-category colors or sequential gradient in brief; authoring handles mechanics.
