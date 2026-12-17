# Signatures

## Contents

- [Typographic signatures](#typographic-signatures)
  - [S1. Tabular numerals throughout](#s1-tabular-numerals-throughout)
  - [S2. Display serif headlines](#s2-display-serif-headlines)
  - [S3. All-caps tracked headlines](#s3-all-caps-tracked-headlines)
  - [S4. Caption-style annotations under every visual](#s4-caption-style-annotations-under-every-visual)
- [Chromatic signatures](#chromatic-signatures)
  - [S5. Single-accent discipline](#s5-single-accent-discipline)
  - [S6. Highlight-and-grey](#s6-highlight-and-grey)
  - [S7. FT pink (or any tinted) surface](#s7-ft-pink-or-any-tinted-surface)
  - [S8. Status-coded KPI cards](#s8-status-coded-kpi-cards)
- [Structural signatures](#structural-signatures)
  - [S9. Composite KPI focus](#s9-composite-kpi-focus)
  - [S10. Hairline rules instead of borders](#s10-hairline-rules-instead-of-borders)
  - [S11. Pill-shaped section labels](#s11-pill-shaped-section-labels)
  - [S12. Modular grid with consistent gutter](#s12-modular-grid-with-consistent-gutter)
- [Iconographic signatures](#iconographic-signatures)
  - [S13. Duotone iconography on KPI cards](#s13-duotone-iconography-on-kpi-cards)
  - [S14. Channel/brand logos in cards](#s14-channelbrand-logos-in-cards)
  - [S15. Status icons in tables](#s15-status-icons-in-tables)
- [Composing tone + signature](#composing-tone--signature)
- [Authoring fresh signatures](#authoring-fresh-signatures)


`signature` = **one defining visual move** shared by every page; what user remembers after closing report. Every report commits to exactly one: pick from gallery, remix entry, or author fresh.

Signature must be:

- **Specific** — not "good typography" but "tabular-numeral KPI values set in monospace, vertically center-aligned in cards"
- **Recurring** — every (relevant) page, not one hero element
- **Tone-coherent** — `Editorial Newsroom` ≠ "neon glow KPIs"

Gallery = pattern library, not enum. Pick listed signature only if it fits audience, data shape, tone, implementation constraints; else author custom w/ same rules: specific, recurring, authorable, coherent. Goal = memorable identity, not gallery compliance.

**Font guardrail:** font names here = design direction. Prefer Power BI-supported fonts or built-in fallbacks (Segoe UI, DIN, Georgia, Consolas, Arial, Calibri, Tahoma, Verdana) so Desktop, Service, mobile, embedded rendering don't silently diverge.

---

## Typographic signatures

### S1. Tabular numerals throughout

> Every number — KPI values, axis labels, table cells, data labels — tabular (monospaced-digit). Number columns align cleanly; patterns read instantly.

**When**: Editorial, FT-style financial, scholarly, heavy quantitative comparison.

**How**:
- Tabular numerals = design intent; Power BI has no reliable theme-level tabular-figure controls
- Prefer fonts w/ consistent digits in Power BI; alignment still fails → monospaced family for KPI/table numeric values only (Cascadia Code, Consolas), labels stay body family
- Verify on test page w/ two value columns of different magnitudes

**Theme direction**:
```json
"textClasses": {
  "callout": { "fontFace": "'Segoe UI', sans-serif", "fontSize": 32 }
}
```

Per-visual: card `value.fontFamily` = monospace family for KPI cards specifically.

### S2. Display serif headlines

> Page titles + section headers in display serif (Source Serif Pro, Merriweather, Georgia). Body + chart text sans. Serif/sans contrast = signature.

**When**: Editorial, Scholarly, FT-style.

**How**:
- `textClasses.title.fontFace` → serif
- `textClasses.largeTitle.fontFace` → serif (visual titles)
- `textClasses.label.fontFace` → sans (data labels legible)
- `textClasses.callout.fontFace` → sans bold (KPI values readable at high contrast)

### S3. All-caps tracked headlines

> Page titles ALL CAPS w/ extra letter-spacing. Deliberate, editorial, Bauhaus. Track headline only, never lowercase body.

**When**: Bauhaus, Industrial, Brand-forward.

**How**: tracking = intent. Power BI lacks reliable `letter-spacing` per text class → never promise exact tracking. Brief sets short headings/section labels uppercase; authoring uses uppercase text + spacing/layout to approximate.

### S4. Caption-style annotations under every visual

> Every chart has small caption (8–9pt) below stating takeaway. Caption = headline; chart = evidence.

**When**: Narrative Story, Scholarly, Editorial.

**How**: per-visual `subTitle.show: true`, `text` = hand-authored takeaway sentence. Subtitle 9pt, fontColor `#6B7280` (mid-grey).

---

## Chromatic signatures

### S5. Single-accent discipline

> One saturated accent throughout; rest greyscale. Eye goes to whatever wears accent.

**When**: Minimal Restrained, Executive landing, primary-metric-with-context reports.

**How**:
- `dataColors[0]` = accent (any saturated hue)
- `dataColors[1..7]` = greyscale ramp (`#9CA3AF`, `#6B7280`, `#4B5563`, `#374151`, `#1F2937`, `#111827`, `#0F172A`)
- Primary KPI value in accent; supporting cards `#374151`
- Every chart: hero series accent, others greys

### S6. Highlight-and-grey

> All bars/lines muted grey EXCEPT highlighted one (top performer, current period, selected category). Highlight = whole story.

**When**: Comparative Benchmark, Operational Monitor, "rank by X" pages.

**How**: per-visual `dataPoint.fill` w/ scope-identity selector for highlighted category → accent. Rest: `dataColors[0]` = `#BDBDBD`.

### S7. FT pink (or any tinted) surface

> Page background = tinted surface (FT pink `#FFF1E5`, cream `#FAF7F0`, mint `#F0FDF4`, etc.), not white/grey. Tint = signature.

**When**: Editorial Newsroom, FT Pink Financial, Scholarly Calm.

**How**: `page.json → objects.background.color` = tint hex w/ `transparency: 0D`. Visual containers stay white `#FFFFFF` to layer.

### S8. Status-coded KPI cards

> Every KPI card accent bar (or background tint) reflects status: green good, amber warning, red bad. Reads as traffic-light board at a glance.

**When**: Operational Monitor, Executive Summary w/ KPI status.

**How**: per-card `accentBar.color` driven by measure (CF). Card backgrounds neutral; accent bar or colored top-border carries signal.

---

## Structural signatures

### S9. Composite KPI focus

> One KPI treatment — primary metric + context — emphasized w/o wasting hero region on bare number. Eye lands on metric, then sees why it matters.

**When**: Executive Summary, landing pages, single-question reports needing immediate metric emphasis.

**How**: compact-but-prominent card/status tile w/ value, delta/reference label, sparkline or threshold band, nearby explanation chart. Supporting cards 28–36pt. Bare single-measure `cardVisual` never occupies largest/dominant region; large hero area → trend, ranked driver, variance, or other explanatory visual.

### S10. Hairline rules instead of borders

> No visual borders. Section breaks = 1px hairline rules (top + bottom of section). Whitespace + rules carry structure; containers invisible.

**When**: Editorial Newsroom, Scholarly Calm, Minimal Restrained.

**How**: per-visual `border.show: false`; `background.show: false` on charts (white-on-white); section dividers = 1px-tall textboxes w/ `background.color: #E5E7EB`.

### S11. Pill-shaped section labels

> Section headers in pill chips w/ rounded ends; every section ("KPIs", "Trends", "Top Performers") own pill. Warm, modern, energetic.

**When**: Playful Energetic, consumer-facing, brand-forward.

**How**: textbox w/ `background.color` (warm tint), `border.radius: 24px`, horizontal padding 16px. Top-left of each section.

### S12. Modular grid with consistent gutter

> Every visual snaps to strict 12-column grid, single gutter (16px or 24px). No off-grid exceptions. Regularity = signature.

**When**: Industrial Dense, Bauhaus Catalog, analyst workbenches.

**How**: brief specifies grid; authoring computes coords so every `x`/`y`/`width`/`height` on grid. Pre-flight checks grid before handoff.

---

## Iconographic signatures

### S13. Duotone iconography on KPI cards

> Every KPI card has duotone icon (filled silhouette + accent overlay) left of value. Icons = consistent visual family.

**When**: Playful Energetic, Corporate Cool w/ personality, B2B SaaS.

**How**: registered PNGs (one per metric) at 32px; consistent sizing + style across card row.

### S14. Channel/brand logos in cards

> One KPI card per channel/platform/region/competitor, each w/ entity's logo. Logo IS card identity.

**When**: multi-platform marketing, competitor benchmarking, multi-region operations.

**How**: one registered PNG per entity. Cards in a row; consistent logo size (32–40px); logo top-left, value centered, label below.

### S15. Status icons in tables

> Every table row has status icon column (✓ / ! / ✗ or custom glyphs). Table reads as status board.

**When**: Operational Monitor, compliance reports, project tracking.

**How**: CF `iconRule` on status measure. Built-in icon set, or register custom PNGs for brand-specific glyphs.

---

## Composing tone + signature

Signature *emerges from* tone, never contradicts it:

| If tone is… | Don't pick signature… | Do pick signature… |
|---|---|---|
| Editorial Newsroom | S11 (pill labels), S13 (duotone icons) | S2 (display serif), S1 (tabular numerals), S10 (hairline rules) |
| Industrial Cockpit | S2 (display serif), S11 (pill labels) | S5 (single-accent), S8 (status-coded cards), S15 (status icons) |
| Playful Energetic | S10 (hairline rules), S5 (single-accent monochrome) | S11 (pill labels), S13 (duotone icons), S14 (channel logos) |
| Minimal Restrained | S13 (duotone icons), S11 (pill labels) | S5 (single-accent), S9 (composite KPI focus), S10 (hairline rules) |
| FT Pink Financial | S11 (pill labels), S13 (duotone icons) | S1 (tabular numerals), S2 (display serif), S7 (pink surface) |
| Monospace Terminal | S2 (display serif), S11 (pill labels) | S1 (tabular numerals), S5 (single-accent), S15 (status icons) |
| Industrial Dense | S11 (pill labels), S9 (KPI-focus — too sparse for dense analysis) | S1 (tabular numerals), S12 (modular grid), S15 (status icons) |
| Clinical Calm | S5 w/ red accent (red reserved for alerts) | S5 w/ teal/sage, S10 (hairline rules), S13 (duotone icons, muted palette) |

Tone + signature disconnected → signature wins visually but reads accidental. Pick signature tone naturally supports.

---

## Authoring fresh signatures

No gallery entry fits → author new. `Design Brief:` may use gallery signature ID/name, remix, or custom one-sentence signature. Never force report into gallery if custom recurring move fits better.

Good signature:

1. **One sentence describes it** — "every KPI card has a hairline rule above the value and the value is set 2× the label size"
2. **Theme-snippet authorable** — concrete `textClasses` / `visualStyles` / per-visual VCO change delivers it
3. **Recurs across pages** — not one-time hero element
4. **Tone-coherent** — fits report mood

Document in brief's `design_identity.signature` w/ same one-sentence pattern.
