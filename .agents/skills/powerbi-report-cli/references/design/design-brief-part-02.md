# Design Brief Contract - Part 2

## Contents

- [Page layout contract](#page-layout-contract)
  - [Canvas](#canvas)
  - [Grid regions](#grid-regions)
  - [Space allocation and balance](#space-allocation-and-balance)
  - [Space allocation counterexamples](#space-allocation-counterexamples)
  - [Header and slicer band](#header-and-slicer-band)
  - [Placements](#placements)
  - [Date slicer example variants](#date-slicer-example-variants)
- [Common region patterns](#common-region-patterns)
  - [Executive Summary with inline slicers](#executive-summary-with-inline-slicers)
  - [Analytical Canvas with filter rail](#analytical-canvas-with-filter-rail)
  - [Operational Monitor](#operational-monitor)
- [Validation checklist](#validation-checklist)


Continuation of `design-brief.md`. Open directly from skill reference index.

## Page layout contract

Every `pages[]` entry must include `layout_contract`. Freeform wireframes/Markdown may explain; not authoritative for geometry.

### Canvas

| Field | Type | Description |
|-------|------|-------------|
| `width` | int | Canvas width px. Greenfield default `1920` (FHD) unless user asks otherwise. |
| `height` | int | Canvas height px. Greenfield default `1080` (FHD) unless user asks otherwise. |
| `margin` | int | Page edge margin px; usually `32` FHD (`24` on 1280 x 720 brownfield). |
| `gutter` | int | Min px between sibling visuals; usually `24` FHD (`16` on 1280 x 720 brownfield). |
| `snap` | int | Coordinate snap grid; use `8`. |

Brownfield: keep existing canvas size unless user approved resize. Tooltip pages may use smaller canvas (e.g. `320 x 240`), same region + placement checks still req.

### Grid regions

Regions = named rectangles on 12-col x 12-row grid. Coords `[col_start, row_start, col_end, row_end]`, 1-indexed, end-exclusive; e.g. `[1, 1, 13, 13]` = full grid.

Rules:

- Region names describe page semantics: `header`, `filters`, `kpis`, `hero`, `detail`, `slicer_rail`; never `r1` or `box2`.
- No region overlap unless intentional + non-data-bearing (e.g. background shape behind group).
- Every placement references defined region.
- Every coord within `[1, 1, columns + 1, rows + 1]`.
- Authoring converts regions → px and snaps `x`, `y`, `width`, `height` to `snap` grid.

### Space allocation and balance

Grid must account for whole page, not just avoid overlap. Common failures: empty regions + oversized heroes → report looks unfinished, key visuals too small to read.

Required rules:

- Every region in `grid.regions` has ≥1 placement OR is named non-data structure (`spacer_*`, `bg_*`, `divider_*`) referenced by non-data placement. Never define empty `footer`, `callout`, `detail`, or `legend` placeholder regions.
- Include `space_audit` under every non-trivial page's `layout_contract` (forces counting occupied space before handoff).
- Empty space computed vs **content cells** = all grid cells − reserved header/slicer band cells − justified filter-rail cells. Analytical/operational/comparative: `empty_cell_pct` `<= 15`. Executive/narrative: `<= 20` OK. Higher → explicit narrative/brand rationale req.
- No contiguous empty band taller than one grid row unless named spacer/divider region w/ placement + rationale. Prefer px gutters for section breaks over empty grid rows.
- Pages w/ 4+ data visuals: no single **non-hero** data region > 45% of content cells. Dominant hero may exceed only if selected archetype variant explicitly calls for one AND `balance_rationale` says why supporting visuals stay readable.
- Pages w/ 2-3 data visuals: balanced halves/thirds usually better than one region swallowing page. Single region > 55% of content cells → hero rationale tied to page question.
- Bare single-value `cardVisual` must not be page's largest/dominant hero region (one number; oversized → low density, starves richer visuals). Use cards in KPI strips, compact status tiles, side callouts. Card-like hero OK only as **composite KPI treatment** w/ explicit context (delta/reference label, sparkline, threshold band, annotation, or paired explanatory chart) + `balance_rationale` explaining tradeoff.
- Side callout, context tile, smart narrative, card-like annotation must add info not already in neighboring chart/table. Needs derived insight basis: variance %, delta, rank shift, gap-to-benchmark, threshold exception, dynamic narrative text. Only value available = same absolute measure plotted next to it → remove callout or repurpose region for richer evidence. Smart Narrative (`aiNarratives`) only if callout must be filter-responsive natural-language summary AND `authoring` mode verified formatting/query mechanics for target report version; else prefer textbox bound to explicit narrative measure or compact KPI/context tile.
- Supporting chart regions floor = 3 cols x 3 rows; 4+ cols or 4+ rows for dense labels, legends, small multiples. Tables ≥ 4 grid rows unless compact top-N spotlight. KPI/card strips = 2 grid rows on standard pages (value + context).

`space_audit` shape:

```yaml
space_audit:
  content_cell_count: <grid cells after excluding reserved header/slicer/rail>
  placed_cell_count: <cells covered by regions with placements>
  empty_cell_pct: <0-100>
  unplaced_regions: []
  largest_region:
    name: <region name>
    pct_of_content: <0-100>
  balance_rationale: <why region sizes match the page's analytical priorities>
```

### Space allocation counterexamples

Counter-example to fix before handoff:

```yaml
regions:
  header: [1, 1, 9, 2]
  filters: [9, 1, 13, 2]
  kpis: [1, 2, 13, 4]
  trend: [1, 4, 7, 9]
  ranking: [7, 4, 13, 9]
  footer: [1, 11, 13, 13]   # no placement references this region
```

Rows 9-11 = dead band; `footer` unplaced. Fix: expand `trend`/`ranking` to row 10 + move real detail table, source note, or navigation/footer placement into remaining row; else remove footer region, let occupied regions fill content area.

Counter-example to fix before handoff:

```yaml
regions:
  header: [1, 1, 13, 2]
  hero:   [1, 2, 13, 8]   # largest region
  detail: [1, 8, 13, 13]
placements:
  - id: total_revenue
    region: hero
    kind: cardVisual       # one measure, no delta/sparkline/threshold context
    field_bindings: Sales[Revenue]
space_audit:
  largest_region: { name: hero, pct_of_content: 50 }
  balance_rationale: "Revenue is important."
```

Card wastes half content area on one number. Fix: move `total_revenue` into 2-row KPI strip or side callout; give hero region to explanatory trend, ranked driver chart, variance chart, map, decomposition visual, or detail table proving headline. Page truly needs KPI hero → composite KPI treatment, stated in `balance_rationale`.

### Header and slicer band

Every standard page must reserve title/header band before content regions.

Required rules:

- Exactly one placement w/ `id: page_title`, `kind: textbox`, non-empty `text`.
- Page title = descriptive insight title, not generic label ("Overview", "Dashboard").
- 1-3 slicers → inline in right-aligned `filters` region sharing header band w/ title. Title stays left anchor.
- More slicers, or variants intentionally exposing larger filter set → side `slicer_rail`/`rail` region; content starts right of rail.
- No chart, card, table, map, or data visual may start under slicer region. Raising z-order ≠ overlap fix.

### Placements

Each placement = one authorable object → one region.

| Field | Required | Description |
|-------|----------|-------------|
| `id` | yes | Stable unique object id. |
| `region` | yes | Region name from `layout_contract.grid.regions`. |
| `kind` | yes | PBIR visual type or object kind (`textbox`, `slicer`, `cardVisual`, `barChart`, `lineChart`, `tableEx`, `azureMap`, `aiNarratives`, etc.). |
| `text` | for textbox titles | Req for `page_title`; recommended for annotations. |
| `slot` / `of` | when sharing | 1-indexed subdivision in shared region. |
| `purpose` | data visuals | One analytical question visual answers. |
| `field_bindings` | data visuals and slicers | `Table[Column]`, `Table[Measure]`, or role map. |
| `slicer_type` | slicers | `between`, `dropdown`, `list`, or other authorable slicer style. |
| `sort_policy` | bar/column/table visuals | `value_desc`, `value_asc`, `category_asc`, `natural_order`, or `none`. |
| `color_strategy` | color-bearing visuals | `measure_match`, `gradient`, `unique`, `semantic`, or `none`. |
| `insight_basis` | callouts, annotations, Smart Narrative, KPI context | Derived comparison, threshold, rank, anomaly, or dynamic text justifying element's space. |
| `comparison_basis` | comparative visuals and callouts | Baseline compared: prior period, plan, target, peer median, selected entity, etc. |
| `callout_value_basis` | side callouts / context tiles | Specific evidence preventing callout from duplicating adjacent chart's absolute measure. |

Multiple visuals share region → `slot` + `of` divide region along longer axis. No `slot` → fills region.

### Date slicer example variants

Executive + annual-grain pages → usually compact Year dropdown or tile slicer:

```yaml
- id: year_slicer
  region: filters
  kind: slicer
  field_bindings: Date[CalendarYear]
  slicer_type: dropdown
```

Full-date `between` slicer only if page needs day/month range exploration AND bound field is renderable Date/DateTime column:

```yaml
- id: date_range_slicer
  region: filters
  kind: slicer
  field_bindings: Date[FullDate]
  slicer_type: between
  insight_basis: "Users compare arbitrary date ranges, not just years."
```

## Common region patterns

### Executive Summary with inline slicers

```yaml
regions:
  header:  [1,  1,  9,  2]
  filters: [9,  1, 13,  2]
  kpis:    [1,  2, 13,  4]
  trend:   [1,  4,  7,  9]
  hero:    [7,  4, 13,  9]
  detail:  [1,  9, 13, 13]
space_audit:
  content_cell_count: 132
  placed_cell_count: 132
  empty_cell_pct: 0
  unplaced_regions: []
  largest_region: { name: detail, pct_of_content: 36 }
  balance_rationale: "KPI strip, two balanced analysis panels, and detail row fill the content area without an unused footer."
```

### Analytical Canvas with filter rail

```yaml
regions:
  header: [1,  1, 13,  2]
  rail:   [1,  2,  3, 13]
  hero:   [3,  2, 13,  7]
  charts: [3,  7, 13, 10]
  detail: [3, 10, 13, 13]
```

### Operational Monitor

```yaml
regions:
  header: [1,  1, 13,  2]
  kpis:   [1,  2, 13,  4]
  tl:     [1,  4,  7,  8]
  tr:     [7,  4, 13,  8]
  bl:     [1,  8,  7, 13]
  br:     [7,  8, 13, 13]
```

## Validation checklist

Before handoff, fix any failure:

- [ ] `generated_by: powerbi-report-cli` + `contract_version` present.
- [ ] Every non-trivial page has `layout_contract.canvas`, `layout_contract.grid.regions`, `layout_contract.placements`.
- [ ] Every page has `page_title` placement w/ non-empty title text.
- [ ] Every placement references defined region.
- [ ] No unintentional region overlap.
- [ ] Every non-spacer region has ≥1 placement.
- [ ] Slicers in `filters`, `rail`, or `slicer_rail` regions, never top-left title anchor.
- [ ] Data visuals don't start under header-band slicer regions.
- [ ] `space_audit` present, no unplaced regions.
- [ ] `empty_cell_pct` within budget (`<= 15` analytical/operational/comparative, `<= 20` executive/narrative unless justified).
- [ ] Largest-region balance justified: no non-hero data region starves supporting visuals; dominant heroes cite archetype variant + keep supporting charts/tables readable.
- [ ] Bare single-value `cardVisual` ≠ largest/dominant region. Card-like KPI hero → composite + rationale names context elements.
- [ ] Every side callout, context tile, Smart Narrative, card-like annotation has `insight_basis` or `callout_value_basis` tied to derived insight; no callout duplicates same absolute measure plotted in adjacent visual.
- [ ] Date slicer type matches grain + audience: executive/annual pages default Year dropdown/tile; full-date `between` reserved for renderable Date/DateTime fields where arbitrary date-range exploration is part of page question.
- [ ] Every chart/map/table placement has `purpose` + `field_bindings`.
- [ ] Bar/column placements specify `sort_policy`.
- [ ] Multi-page reports set report-wide `navigation_model`; each `drillthrough`-role page pairs w/ `Back` button; nav/button labels destination-scented (not "Page 2").
- [ ] Every color-bearing measure visual has `color_strategy` resolvable against `color_map`.
