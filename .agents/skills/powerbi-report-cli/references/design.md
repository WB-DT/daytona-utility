
## Contents

- [Must/Prefer/Avoid](#mustpreferavoid)
  - [MUST](#must)
  - [PREFER](#prefer)
  - [AVOID](#avoid)
- [Topic Files and Examples](#topic-files-and-examples)
- [Workflow](#workflow)
  - [Step 0 — Data-First Investigation](#step-0--data-first-investigation)
  - [Step 1 — Design Identity](#step-1--design-identity)
  - [Step 2 — Archetype Router](#step-2--archetype-router)
  - [Step 3 — Chart Selection](#step-3--chart-selection)
  - [Step 4 — Visual Configuration](#step-4--visual-configuration)
  - [Step 5 — Theme](#step-5--theme)
  - [Step 6 — Canonical Design Contract](#step-6--canonical-design-contract)
  - [Step 7 — Review and Handoff](#step-7--review-and-handoff)
- [Gotchas](#gotchas)

<!-- Mode reference for the `powerbi-report-cli` skill. Loaded on demand from `skills/powerbi-report-cli/SKILL.md` when the request matches the `design` mode. -->

# powerbi-report-cli design mode -- Power BI Report Visual Design

Commit design identity (tone + signature), route each page to an archetype, apply color, typography, iconography, layout, interactivity, accessibility principles.

**Scope boundary** — decides *what* + *why*; does **not** write PBIR. Contract → `authoring` mode for all file mechanics (pages/visuals, theme registration, expressions, formatting objects, validation).

## Must/Prefer/Avoid

### MUST

- Inspect semantic model/available fields before design decisions.
- Concrete choices: tone, signature, page archetype, chart rationale, layout, color, typography, accessibility.
- File mechanics → `authoring` mode; no PBIR edits here.

### PREFER

- Ask only for missing inputs that materially change outcome.
- Load references on demand, not whole catalog.
- Emit `Design Brief:` when design will be implemented.

### AVOID

- Creating pages, visuals, filters, themes, PBIR files directly.
- Vague "make it modern" advice w/o concrete layout/color/chart decisions.
- Replacing planning workflow for broad create/build requests.

## Topic Files and Examples

Root = workflow, theme, gotchas, contract template. Topic files:

| File | When to read |
|------|-------------|
| `references/design/tone-catalog.md` | No specific tone, or need concrete palette/type choices |
| `references/design/signatures.md` | Picking/refining signature visual move |
| `references/design/archetype-composition.md` | Multi-page; page roles or variant rotation unclear |
| `references/design/archetypes/<name>.md` | **Read before** laying out each page — layout template, density, chart mix |
| `references/design/chart-selection.md` | **Read before** selecting a chart type — encoding hierarchy, purpose matching |
| `references/design/visual-cookbook.md` | **Read before** configuring any visual — sort, color, labels, CF per type |
| `references/design/layout.md` | **Read before** placing visuals on canvas — 8-px grid, composition templates |
| `references/design/color.md` | Palette, color semantics, gradients, CF |
| `references/design/typography.md` | Font sizes, pairings, weights |
| `references/design/assets/base.json` | **Read before** theme work for generated reports — keep its textbox/card/table per-type safeguards in custom theme |
| `references/design/interactivity.md` | Drill-through, bookmarks, cross-filter rules |
| `references/design/brownfield.md` | Redesigns, restyles, theme swaps, branding |
| `references/design/accessibility.md` | **Read before** finalizing any report — WCAG checklist, alt text, contrast |
| `references/design/anti-patterns.md` | **Read before** finalizing any report — common failures + fixes |
| `references/design/pre-flight-checklist.md` | Full checklist before handoff/final audit |
| `references/design/design-brief.md` | **Read before handoff** — full `Design Brief:` template, mechanical `layout_contract` schema, title/header band, slicer placement, non-overlap rules, validation checklist |

## Workflow

### Step 0 — Data-First Investigation

Inspect model first (Semantic Model MCP, else `.tmdl` files). Sample top-N rows per table → distributions, cardinality, magnitudes. Catalog tables, columns, measures, hierarchies, relationships; map measure+dimension → question answered.

### Step 1 — Design Identity

Before archetypes/charts commit **tone** (feel) + **signature** (one defining visual move recurring across pages). No identity in prompt → choose/remix/author via `references/design/tone-catalog.md` + `references/design/signatures.md`; no force-fitting; identity must drive palette, typography, layout, recurring treatment. Brownfield → `references/design/brownfield.md`; capture current + target.

### Step 2 — Archetype Router

Route **per page**, not per report: even a broad ask ("a report covering everything about our business") splits into pages w/ different audiences, purposes, cadences → archetypes.

| Signal | Archetype | Reference |
|--------|-----------|-----------|
| C-suite, board, GM; ≤10 s scan; "is it on track?" | **Executive Summary** | `references/design/archetypes/executive-summary.md` |
| Shift operator, NOC, wallboard; "is it broken?" | **Operational Monitor** | `references/design/archetypes/operational-monitor.md` |
| Analyst; hypothesis testing; "why did X happen?" | **Analytical Canvas** | `references/design/archetypes/analytical-canvas.md` |
| Author-driven argument; "here's what happened" | **Narrative Story** | `references/design/archetypes/narrative-story.md` |
| Ranking, benchmarking, variance; "relative to what?" | **Comparative Benchmark** | `references/design/archetypes/comparative-benchmark.md` |

Ambiguous → **Analytical Canvas** (most flexible).

**Vague prompts: ASK before routing.** Vague = audience, purpose, page count, or filtering depth missing → **stop and offer 2–3 concrete named options** in user terms (never archetype names), each an archetype + variant combo fit to Step 0 model. Pick → proceed; unsure → one narrowing follow-up; max two rounds, then pick best + note assumption in `variant_rationale`.

**Then pick a layout variant.** Each archetype has **2–3 layout variants** (A / B / C) + selection table keyed on data signals; walk it per page w/ Step 0 data shape. Do NOT default to A by habit. Record `layout_variant` + `variant_rationale` (driving signal) in `Design Brief:`.

**Treat archetype zones as advisory, not mandatory.** Variant = starting point,
not checklist; every card/callout/annotation/context tile must answer a
distinct question. Model lacks derived insight (delta, variance %, rank shift,
exception threshold, baseline, dynamic text) → drop/repurpose zone, never
duplicate an absolute measure.

Multi-page: `references/design/archetype-composition.md` (see `design/archetype-composition.md`) — compositions (Executive + Drill, Ops + Detail, Story + Evidence, Multi-domain) + variant rotation. Avoid mono-archetype reports; same-archetype pages rotate variants where data supports.

### Step 3 — Chart Selection

`references/design/chart-selection.md` (see `design/chart-selection.md`): question → visual type. Encoding: position → length → angle → area → hue. Sample data first — flat-line line chart or two-bar bar chart = wrong visual.

### Step 4 — Visual Configuration

`references/design/visual-cookbook.md`: per-type sort, color, labels, axis, CF. `references/design/layout.md` before placing visuals.

### Step 5 — Theme

Theme follows Step 1 identity. Generated reports: start from
`references/design/assets/base.json` or keep its per-type safeguards in custom
theme: `textbox` padding/background/border overrides, `cardVisual` zero
padding/card spacing, table grow-to-fit, hidden visual headers, type-specific
chart defaults. No blunt wildcard `visualStyles["*"]["*"].padding` /
background unless every affected type checked + overridden. Existing theme →
keep unless theme swap/brand refresh asked. Registration (incl. `$schema`
version when adapting `references/design/assets/base.json`) → `authoring` mode
skill.

### Step 6 — Canonical Design Contract

`Design Brief:` YAML = contract w/ `authoring` mode; every field concrete from
Steps 0-5 + mechanical `layout_contract` per page.

Planner workflow → embed in `_brief/report-spec.md` under "Canonical design
contract". Full template, rationale, brownfield fields, escape hatch, page
schema, examples, checklist → `references/design/design-brief.md`.

Req: provenance `generated_by: powerbi-report-cli` + `contract_version`. Greenfield = FHD (`1920 x 1080`) unless user asks otherwise; brownfield keeps canvas unless resize approved. Non-trivial page handoff only once `layout_contract` has `page_title` placement, reserved header/slicer band or justified filter rail, `space_audit`, non-overlapping regions/placements.

Minimal shape:

```yaml
Design Brief:
  generated_by: powerbi-report-cli
  contract_version: 1
  mode: greenfield
  design_identity: { tone: <tone>, signature: <signature> }
  navigation_model: <page_navigator | buttons | bookmark_navigator | none>  # primary report-wide nav (see references/design/interactivity.md § Navigation Model Decision)
  pages:
    - name: <descriptive insight title>
      role: <landing | detail | drillthrough | tooltip>
      archetype: <Executive | Analytical | Operational | Narrative | Comparative>
      layout_variant: <A | B | C>
      variant_rationale: <one sentence: which data signal drove this pick>
      navigation: []   # nav elements/actions on this page; [] if none. Each: { element: <page_navigator|button|bookmark_navigator>, action: <PageNavigation|Back|Bookmark|Drillthrough|ApplyAllSlicers|ClearAllSlicers|WebUrl|Qna>, target: <page name|bookmark|url> }
      layout_contract:
        canvas: { width: 1920, height: 1080, margin: 32, gutter: 24, snap: 8 }
        grid:
          columns: 12
          rows: 12
          regions:
            header:  [1, 1, 9, 2]
            filters: [9, 1, 13, 2]
            body:    [1, 2, 13, 13]
        placements:
          - id: page_title
            region: header
            kind: textbox
            text: <descriptive insight title>
          - id: <visual_or_slicer_id>
            region: <defined region>
            kind: <cardVisual | barChart | lineChart | tableEx | slicer | azureMap | ...>
            purpose: <one analytical question>
            field_bindings: <Table[Field] or role map>
        space_audit:
          content_cell_count: <cells after excluding reserved header/slicer/rail>
          placed_cell_count: <cells covered by regions with placements>
          empty_cell_pct: <0-100>
          unplaced_regions: []
          largest_region: { name: <region>, pct_of_content: <0-100> }
          balance_rationale: <why region sizes match analytical priorities>
```

**Minimal-brief escape hatch** (trivial single-visual asks): 3 lines —
`mode`, `design_identity { tone, signature }` (or `unchanged` in brownfield),
the one decision. Examples: `references/design/design-brief.md`.

### Step 7 — Review and Handoff

Critically review contract against `references/design/design-brief.md` +
`references/design/pre-flight-checklist.md` (brownfield: also
`references/design/brownfield.md` items); fix before handoff.

Independent review possible (separate pass/colleague) → do it; fresh eyes catch layout gaps, missing slicers, monochrome charts, raw field names, unpropagated tone.

Passes → hand off to `authoring` mode.

## Gotchas

Check each.

**Tone declared but never propagated** — `tone: editorial newsroom` w/ same typography, palette, gridlines/borders as any report. Tone must *show up* in concrete choices; walk tone-catalog row's downstream-choices column.

**Page background** — intentional surface every page; white canvas + white containers = flat visuals bleeding into background. `page.json` mechanics = authoring.

**No overlap / clipped controls** — no overlapping bounding boxes unless intentional (e.g. annotation shape behind chart). Top-bar slicers share reserved title/slicer band: title left anchor, slicers right; charts/cards start below band. Higher slicer z-order ≠ fix.

**Redundant callouts** — callout/KPI tile repeating adjacent chart's absolute
measure = noise. Need `insight_basis` / `callout_value_basis` tied to derived
comparison, threshold, rank, anomaly, or generated narrative; else remove, give
space to chart, table, filter context, or annotation.

**Temporal slicer grain** — no reflexive full-date `Between` slicer just because
a date column exists. Executive pages + annual-grain data → Year dropdown/tile
unless day/month range exploration needed and column is renderable
Date/DateTime.

**Textbox scrollbar** — height must fit font + VCO/theme padding, else scrollbar. Formula: `max(18, ⌈fontSize × 25/16⌉) + padding_top + padding_bottom`. Wildcard theme padding → textbox zero-padding override or taller textbox.

**Color-map contract** — every measure-bound visual follows `Design Brief.color_map`. `measure_match` = same base color across cards, lines, bars, maps, tables; `gradient` = tint → base for that measure. Audit for mismatches before handoff.

**Monochrome bars** — single-measure bars may all share one color (PBI colors by series, not category). Category contrast needed → specify per-category/gradient in brief; authoring does mechanics. Never duplicate field as category + legend as workaround.

**Raw field names** — agents leave raw names (`method_category`, `customer_id`, `Count of order_line_id`, `date_of_enrolment`) on axes, headers, legends. Check every axis label, column header, legend entry, card label; set human-readable display names.

**Display names for aggregations** — "Total Fights" or "Students", not "Sum of fight_key" or "Count of student_id". Via projection `displayName` or axis title override.

**Percentage formatting** — decimal rates (e.g., 0.53) show "53%", not "0.53": format string `"0%"` or `"0.0%"`.
