# Layout Composition

## Contents

- [Core Principles](#core-principles)
- [Reading Patterns](#reading-patterns)
- [Grid System](#grid-system)
  - [8-Point Base Grid](#8-point-base-grid)
  - [12-Column Grid](#12-column-grid)
  - [Concrete Arithmetic (FHD 1920 x 1080 canvas)](#concrete-arithmetic-fhd-1920-x-1080-canvas)
- [Slicer Placement Rules](#slicer-placement-rules)
  - [1–3 slicers — inline with title](#13-slicers--inline-with-title)
  - [4+ slicers — vertical filter rail](#4-slicers--vertical-filter-rail)
  - [Bounds and overlap](#bounds-and-overlap)
- [Visual Hierarchy Levers](#visual-hierarchy-levers)
- [Whitespace Tiers](#whitespace-tiers)
- [Space Allocation Rules](#space-allocation-rules)
  - [Composition Templates](#composition-templates)
- [Power BI Grounding](#power-bi-grounding)


## Core Principles

1. **Top-left = heaviest message** — readers start there → descriptive title, primary KPI callout, or hero chart.
2. **Align to grid** — every edge snaps to 8px; misalignment = carelessness.
3. **Whitespace = structure** — gaps separate groups better than borders/boxes.
4. **Size + contrast + position = hierarchy** — largest, highest-contrast, best-positioned element seen first.
5. **Group by proximity, not boxes** — 8–16px apart = related; ≥32px = distinct (Gestalt).
6. **7 ± 2 visual groups per page** — more overwhelms working memory; fewer may under-inform.
7. **Repetition = rhythm** — consistent sizing, spacing, placement across pages → trust + scannability.

---

## Reading Patterns

| Pattern | Shape | When to Use | Archetype Fit |
|---|---|---|---|
| **F-pattern** | Left-anchored, top-heavy scanning | Dense analytical pages, tables, filter rails | Analytical, Operational |
| **Z-pattern** | Top-left → top-right → bottom-left → bottom-right | Sparse exec summaries, narrative pages | Executive, Narrative |

**F-pattern**: left column holds navigation (slicers, filter rail), eye scans right into content. **Z-pattern**: clear headline + hero visual + few supporting elements.

---

## Grid System

### 8-Point Base Grid

All spacing, sizing, positioning = multiples of 8px.

| Value | Pixels | Use |
|---|---|---|
| 1 unit | 8 | Min internal padding |
| 2 units | 16 | Tight spacing between visuals in group |
| 3 units | 24 | Standard spacing between groups, page margins |
| 4 units | 32 | Section breaks, major separations |
| 6 units | 48 | Banner height, header strip |

### 12-Column Grid

Greenfield default FHD (`1920 x 1080`) unless user asks otherwise. Brownfield keeps existing canvas unless resize approved.

12-track grid inside page margins. FHD: 32px margins each side (`1856px` usable), 24px gutters → `1592px` for 12 equal tracks ≈ 132.7px/track. N-track span = `(N * 132.7) + ((N - 1) * 24)`, rounded to 8px grid at placement. Existing 1280px canvases: 24px side margins + compact gutters (usually 16px), or ratio placements; don't copy FHD px widths. Multi-span rows: one gutter between adjacent visuals; e.g. 8 + 4 split ≈ 1229px + 24px gutter + ~603px.

| Layout | Columns | Span Width (before final 8px rounding) | Use |
|---|---|---|---|
| Full width | 12 | ~1856 FHD / ~1232 720p | Hero chart, full-width table |
| Two-thirds + one-third | 8 + 4 | ~1229 + ~603 FHD | Primary chart + slicer panel |
| Half + half | 6 + 6 | ~916 + ~916 FHD | Side-by-side comparison |
| Asymmetric 7-5 | 7 + 5 | ~1072 + ~760 FHD | Narrative: hero chart + annotation |
| Asymmetric 8-4 | 8 + 4 | ~1229 + ~603 FHD | Analytical: chart + detail panel |
| Thirds | 4 + 4 + 4 | ~603 each FHD | KPI cards row, small multiples |
| Quarters | 3 + 3 + 3 + 3 | ~446 each FHD | 4-up status tiles |

### Concrete Arithmetic (FHD 1920 x 1080 canvas)

```text
Canvas:       1920 x 1080
Margins:      32px each side -> usable 1856 x 1016
Header:       72px tall -> content area 1856 x 944
Footer:       optional; do not reserve a footer band unless it has content
```

---

## Slicer Placement Rules

Placement by count; few slicers inline w/ title → keep full chart width.

| Slicer count | Placement | Width impact |
|---|---|---|
| **1–3** | Inline w/ title row | Zero — cards + charts span full content width |
| **4+** | Vertical filter rail, usually 2 grid columns | F-pattern; slicers fill column |

**Key rule**: vertical rail justified only if slicers fill ≥50% of column height. 3 dropdowns in full-height rail → too much dead space → keep inline w/ title.

### 1–3 slicers — inline with title

Slicers at right end of title row. Each ≈12% page width (≈230px FHD, 160px on 1280px; ≈10% for short labels like "Year"), h=64 FHD or h=56 on 1280px, 16-24px apart. Title textbox fills remaining left width. Reserve entire title/slicer band before placing any chart/card/table below; band belongs to title first, slicers right-aligned. Slicer taller than standard header band → enlarge reserved band; never start next row under slicer. Z-order can't fix bad layout — only decides which overlapping visual hides other.

```text
┌──────────────────────────────┬──────────┬──────────┬──────────┐
│  TITLE                       │ Slicer 1 │ Slicer 2 │ Slicer 3 │
├──────────┬──────────┬────────┴──┬───────┴──────────┴──────────┤
│ Card 1   │ Card 2   │ Card 3   │ Card 4                      │  full width
└──────────┴──────────┴──────────┴──────────────────────────────┘
```

### 4+ slicers — vertical filter rail

Canonical F-pattern. Rail usually 2 grid columns: ≈310px FHD, ≈206px on 1280px brownfield. Content = remaining width. Full template → `archetypes/analytical-canvas.md`.

### Bounds and overlap

- No visual bounding-box overlap unless deliberate + non-data-bearing (e.g. background shape behind group).
- Slicers = interactive controls → fully visible in screenshots; lower portions never behind charts/tables.
- Compute `right = x + width`, `bottom = y + height`; same-layer siblings need horizontal or vertical gap.
- ≥16px between grouped visuals; ≥24px between major sections.

---

## Visual Hierarchy Levers

| Lever | How to Apply | Rule |
|---|---|---|
| **Size** | Hero largest only if page has true hero question; else balance halves/thirds | Size reflects analytical priority, not habit |
| **Contrast** | Dark/saturated on light canvas | High = primary; low = context |
| **Position** | Top-left = #1; center = hero; bottom-right = least | Natural reading order |
| **Rule of thirds** | Focal point at thirds-grid intersection | Dynamic, non-centered compositions |
| **Gestalt proximity** | 8–16px gap = "these belong together" | 32px+ gap = "these are separate groups" |
| **Enclosure** | Light background fill to group (sparingly) | Only if proximity alone ambiguous |

---

## Whitespace Tiers

| Tier | Pixels | Use |
|---|---|---|
| **Tight** | 16 | Visuals in same logical group |
| **Normal** | 24 | Between groups, page edge margins |
| **Section** | 32 | Major sections (header/body, body/footer) |

**Rule**: one tier intra-group, one inter-group. Never three spacing values in one row of visuals.

---

## Space Allocation Rules

Use `layout_contract.space_audit` from `design-brief.md` before handoff. Goal: no dead bands, no unreadable supporting visuals (not packing every pixel).

- No region unless placement uses it, except named structural regions (`spacer_*`, `divider_*`, `bg_*`) w/ non-data placement.
- Analytical/operational/comparative: ≤ 15% content cells empty. Executive/narrative: ≤ 20% when whitespace supports story.
- Supporting chart regions floor 3 cols x 3 rows; dense labels, legends, small multiples → 4+ cols or 4+ rows.
- Tables ≥ 4 grid rows unless compact top-N spotlights.
- KPI/card strips = 2 grid rows on standard pages (context/reference labels).
- No single non-hero region swallows page. Region > 45% content cells on page w/ 4+ data visuals → brief explains why it's hero + how rest stay readable.
- Bare single-value `cardVisual` never hero/largest region; footprint = info density: compact KPI strip, status tile, side callout. Large hero regions → charts/tables/maps explaining change, ranking, distribution, exceptions, drivers. KPI hero must be composite w/ context (delta/reference label, sparkline, threshold band, annotation, nearby explanatory chart).

---

### Composition Templates

Each archetype file ships **2–3 layout variants** (A / B / C) + selection table keyed on data signals. Read archetype reference for page type, walk selection table, pick variant data calls for — do NOT default to variant A by habit:
- `archetypes/executive-summary.md` — A. Hero-Right · B. KPI-Strip · C. Headline-Hero
- `archetypes/analytical-canvas.md` — A. Filter-Rail · B. Inline-Slicers · C. Small-Multiples-Grid
- `archetypes/operational-monitor.md` — A. 4-Up Status · B. Wallboard · C. Incident-First
- `archetypes/narrative-story.md` — A. 7/5 Split · B. Single-Column-Scroll · C. Annotated-Hero
- `archetypes/comparative-benchmark.md` — A. Side-by-Side · B. Stacked-Pairs · C. Slope-Graph-First

---

## Power BI Grounding

| Property | Key / Location | Notes |
|---|---|---|
| Page size | `page.width`, `page.height` | Greenfield default 1920×1080; brownfield keeps existing size unless resize approved |
| Visual position | `position.x`, `position.y` | Snap to multiples of 8 |
| Visual size | `position.width`, `position.height` | Snap to multiples of 8 |
| Z-order | `position.z` | Increment by 1000 for layering headroom |
| Tab order | `tabOrder` | Must match visual reading order (a11y) |
| Bounds constraint | — | No visual beyond page width/height |
| Page background | `wallpaper` / `background` | White/near-white |

---

> Anti-patterns: see references/design/anti-patterns.md
