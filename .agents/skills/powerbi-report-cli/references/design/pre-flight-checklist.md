# Pre-Flight Checklist

## Contents

- [Identity (Step 1)](#identity-step-1)
- [Routing (Steps 2–3)](#routing-steps-23)
- [Theme & propagation (Step 1 → Step 5)](#theme--propagation-step-1--step-5)
- [Page-level layout (Step 6)](#page-level-layout-step-6)
- [Accessibility (Step 7)](#accessibility-step-7)
- [Final visual audit (after build)](#final-visual-audit-after-build)


Walk before handing report spec/design contract to `authoring` mode. Fix failures first — authoring implements faithfully, flaws included.

Brownfield → also walk `brownfield.md` § *Brownfield-specific Pre-Flight items*.

## Identity (Step 1)

- [ ] **Single source of truth** — if writing files, `_brief/report-spec.md` holds user-readable spec + exactly one fenced `yaml` block beginning `Design Brief:`.
- [ ] **Markdown/YAML alignment** — every page, core visual, design identity, model requirement, delivery boundary promised in Markdown present in embedded YAML. Conflict → fix spec before authoring.
- [ ] **Implementation authority clear** — prose = context; embedded `Design Brief:` YAML = canonical implementation contract.

- [ ] **Tone committed** — `design_identity.tone` = named catalog entry from `tone-catalog.md`, OR short elaboration pinning down feel. One-word tones ("modern", "professional") not enough → replace.
- [ ] **Signature committed** — `design_identity.signature` names one concrete move from `signatures.md` or authored equivalent. Recurs on every (relevant) page.
- [ ] **Tone and signature coherent** — signature fits tone (see signatures.md § Composing tone + signature). Feel + visual move diverge → re-pick.
- [ ] **Brownfield two-value form** — `mode: brownfield` → `current_tone` + `current_signature` filled (or explicitly "indistinct" / "none"). Redesign delta reasoned in brief.

## Routing (Steps 2–3)

- [ ] **Vague prompt handled** — request missing audience, purpose, page count, or filtering depth → brief shows 2–3 named options offered + one confirmed (or, after two rounds, assumption documented in `variant_rationale`). Do NOT silently guess on vague prompt and ship brief.
- [ ] **Per-page archetype routing** — each page's archetype from its own audience/purpose/cadence, not inherited from page 1. Multi-page reports over distinct subject areas mix archetypes. 3+ pages sharing one archetype = smell → re-route each independently.
- [ ] **Layout variant per page** — every page declares `layout_variant` (A/B/C) AND one-sentence `variant_rationale` citing driving data signal. Same-archetype pages rotate variants where data supports (see `archetype-composition.md` § Cross-page variant rotation).

## Theme & propagation (Step 1 → Step 5)

- [ ] **Theme handoff explicit** — custom theme needed → brief states theme name, palette/text changes, asks `authoring` mode to handle registration mechanics.
- [ ] **Theme/per-visual boundary captured** — props possibly needing per-visual treatment (border radius, padding, page background transparency, gradient stops, card accent bar) called out for `authoring` mode.
- [ ] **Generated-report theme safeguards preserved** — creating/adapting custom theme → keep `references/design/assets/base.json` per-type safeguards: textbox zero padding/background/border, `cardVisual` zero padding/card spacing, table grow-to-fit styling, hidden visual headers, chart defaults.
- [ ] **Tone propagated to typography** — tone calls for display serif (Editorial) → theme sets serif `textClasses.title.fontFace`. Tone w/o typography change reads accidental.
- [ ] **Tone propagated to color** — `dataColors` reflects tone-catalog row's accent guidance, not base Okabe-Ito as-is.
- [ ] **Measure color map complete** — every measure in color-bearing card/chart/map/table has `color_map` entry or documented reason for category/semantic colors.
- [ ] **Tone propagated to iconography** — iconography part of signature → icon style (filled/outline/duotone) matches tone, consistent across report.

## Page-level layout (Step 6)

- [ ] **Page background set** (`#F3F2F1` or similar off-white, OR tone-aligned tinted surface from tone-catalog) on every page w/ explicit `transparency: 0D`.
- [ ] **Descriptive insight titles** every page — not "Overview"/"Dashboard" but "Language Courses Drive 45% of All Enrollment".
- [ ] **Every chart has explicit VCO `title.text`** + intentional subtitle — subtitle for time window, active filter, units, comparison baseline, caveat; omit/disable if it repeats title, obvious measure, raw field name.
- [ ] **KPI cards show context** (`referenceLabel` or subtitle) — no bare numbers.
- [ ] **Callouts earn their space** — every side callout/context tile/Smart Narrative has `insight_basis` or `callout_value_basis` tied to delta, variance %, rank shift, threshold, benchmark gap, anomaly, dynamic narrative text. No callout repeats same absolute measure shown in adjacent chart/table.
- [ ] **Bar/column charts sorted** by value desc.
- [ ] **No unintended monochrome bars** — category contrast matters → specify value-gradient or per-category color intent.
- [ ] **Clean display names everywhere** — no raw field names (`subject_name`, `Count of fight_key`), no default aggregation labels (`Sum of X`).
- [ ] **Slicers on pages w/ 3+ data visuals** — right field, type (dropdown/list/between), position (top-bar/left-rail).
- [ ] **Date slicer matches grain** — executive/annual pages default Year or Period dropdown/tile; full-date `between` only for renderable Date/DateTime fields when arbitrary date-range exploration is part of page question.
- [ ] **Slicer/header band reserved** — top-bar slicers fully inside reserved title/slicer band; title = left anchor, slicers right-aligned. No chart/card/table starts under slicer rectangle. Taller slicers → taller band.
- [ ] **Geography routed by question** — location/spatial distribution carries message → consider `azureMap` first; geography only ranked category → sorted bar OK, rationale says so.
- [ ] **No pie/donut w/ >5 slices** — sorted horizontal bar.
- [ ] **No text month/quarter names on time-series axes** — use Date column.
- [ ] **Every coordinate on 8-px grid** (x, y, width, height all multiples of 8).
- [ ] **Greenfield canvas defaults to FHD** — `1920 x 1080` unless user requested/approved other. Brownfield keeps existing canvas unless resize approved.
- [ ] **No unintended overlaps** — sibling bounding boxes don't overlap unless intentional + non-data-bearing.
- [ ] **No unplaced regions** — every non-spacer region in `layout_contract` has ≥1 placement. Remove empty footer/callout/detail regions or fill w/ real content.
- [ ] **Space audit passes** — `space_audit` exists, `unplaced_regions` empty, `empty_cell_pct` within budget (`<=15` analytical/operational/comparative, `<=20` executive/narrative unless justified).
- [ ] **Visual balance intentional** — no non-hero data region starves supporting visuals; supporting charts ≥ 3x3 grid cells, tables ≥ 4 rows, KPI/card strips 2 rows on standard pages.
- [ ] **No oversized bare card hero** — single-value `cardVisual` ≠ largest/dominant region. Intentional KPI hero → composite (delta/reference label, sparkline/threshold context, annotation, or adjacent explanatory chart) + `balance_rationale` justifies space.
- [ ] **Textbox heights sufficient** — no scrollbars (height formula: `max(18, ⌈fontSize × 25/16⌉) + padding_top + padding_bottom`).
- [ ] **Per-visual formatting needs explicit** — background, border/radius, padding, visualHeader, card accent-bar reqs stated in brief when design depends on them.
- [ ] **Card padding/gutters intentional** — card-specific padding/background/spacing, not accidental wildcard theme padding → white gutters or clipped content.
- [ ] **Canvas filled** — no dead footer band or >20% whitespace gap; expand bottom-row visuals, add real detail/footer placement, or rebalance rows if canvas looks empty.

## Accessibility (Step 7)

- [ ] **WCAG contrast** verified every text/background pair (page background ↔ axis labels; card background ↔ card values; chart plot ↔ legend; tooltips; CF cell colors).
- [ ] **Tab order matches reading order** — Selection pane reordered every page.
- [ ] **Alt text per visual** — content-specific, not "Bar chart".
- [ ] **Color encoding has redundant cue** when color carries meaning (data labels, shape, pattern).

## Final visual audit (after build)

- [ ] **Squint test** — each page screenshot: one element jumps out (hero / signature). Nothing jumps → flat hierarchy.
- [ ] **Sibling test** — pages side-by-side read as one family (border radius, type, accent usage consistent).
- [ ] **Identity propagation visible** — stranger could describe tone in a sentence (tests whether tone does real work).
- [ ] **No clipped controls or scrollbars** — slicers, textboxes, cards, legends, tables fully visible in screenshots.
- [ ] **Color-map audit passes** — every visual using same measure reuses its color; gradients use that measure's tint/base pair.
