# Card Visual Authoring Guide - Part 2

## Contents

- [Card Sizing (Required)](#card-sizing-required)
  - [Step 0: Read the canvas height](#step-0-read-the-canvas-height)
  - [Step 1: Compute dimensions](#step-1-compute-dimensions)
  - [Step 2: Resolve effective values from cascade](#step-2-resolve-effective-values-from-cascade)
  - [Step 3: Verify no clipping](#step-3-verify-no-clipping)
  - [Step 4: Width considerations](#step-4-width-considerations)
  - [Step 5: Apply in PBIR](#step-5-apply-in-pbir)
  - [Default values (cascade resolution)](#default-values-cascade-resolution)
  - [Worked examples](#worked-examples)
- [Card Sizing Anti-Patterns](#card-sizing-anti-patterns)


Continuation of `card.md`; open directly from skill reference index.

## Card Sizing (Required)

> Before creating/resizing any `cardVisual`, compute all sizing vals w/ formula below. Cards MUST be **compact** (don't crowd detail visuals) AND **not clipped** (text fully visible).

### Step 0: Read the canvas height

From page's `page.json`:
```
<Report>.Report/definition/pages/<pageId>/page.json → "height"
```
Common: 720 (standard), 1080 (Full HD), 600 (mobile).

### Step 1: Compute dimensions

Fonts scale w/ canvas. Height **generated** = content minimum for those fonts (never hardcoded) → no clipping, no empty band. Canvas budget only *caps* height (crowd-out guard); never added to it.

```
# 1. Fonts scale with the canvas — floored and capped
value_font_size = min(28, max(12, floor(canvas_height * 0.028)))
label_font_size = min(14, max(8,  floor(value_font_size * 0.55)))

# 2. Fixed inner geometry (applied by the Step 5 recipe)
vco_padding = 8   # visualContainerObjects.padding — outer breathing room
inner_pad   = 8   # objects.padding.paddingUniform — keeps text off the accent bar / edge
spacing     = 2   # verticalSpacing between value and label

# 3. Height = content minimum for those fonts (label budgeted at >=12pt)
render(fs)         = ceil(fs * 1.5)
content_min        = 2*vco_padding + 2*inner_pad + spacing
                   + render(value_font_size) + render(max(label_font_size, 12))
target_card_height = content_min

# 4. Canvas budget cap (crowd-out guard): height must stay <=15% of canvas
canvas_cap = floor(canvas_height * 0.15)
if content_min > canvas_cap:
    reduce value_font_size (then label_font_size) toward the floors until
    content_min <= canvas_cap    # if already at the floors, the canvas is too small for cards
horizontal_padding = vco_padding
```

> **Caps 28/14pt, floors 12/8pt.** Caps → no oversized fonts on large canvases; floors → legible. Fonts at floor + `content_min` still > canvas cap → canvas too small for cards.

**Quick Reference** (height = generated content minimum):

| Canvas Height | Value Font | Label Font | Card Height |
|---------------|------------|------------|-------------|
| 400px | — | — | **Not supported** — 15% cap (60px) < 70px minimum |
| 600px | 16pt | 8pt | 76 px |
| 720px | 20pt | 11pt | 82 px |
| 1080px | 28pt (cap) | 14pt (cap) | 97 px |

> Heights use **compact recipe** (Step 5): inner padding 8, VCO padding 8. Label budgeted at >=12pt even if smaller font set → shown/hidden label never clips.

**Cards w/ reference labels** → +~16px to `target_card_height` (3rd text line: reference value/label pair).

### Step 2: Resolve effective values from cascade

Modifying existing card or custom theme active → resolve effective vals before verifying. Sources, priority order (first match wins):

1. **Visual file** (`visual.json` → `objects` and `visualContainerObjects`)
2. **Custom theme** → `visualStyles.cardVisual.*` (type-specific)
3. **Custom theme** → `visualStyles.*.*` (global wildcard)
4. **Custom theme** → `textClasses.callout.fontSize` (for value default)
5. **Base theme** → `visualStyles.cardVisual.*` (content padding, spacing)

**Base theme** (`StaticResources/SharedResources/BaseThemes/*.json`) content-area defaults:
- `visualStyles.cardVisual.*.padding.paddingUniform` → content inner padding
- `visualStyles.cardVisual.*.layout.paddingUniform` → content outer padding
- `visualStyles.cardVisual.*.spacing.verticalSpacing` → value↔label gap

> **Content-area defaults = `cardVisual` runtime built-in, usually absent from theme file.** Effective: **`padding.paddingUniform ≈ 12`** (inner callout) + **`layout.paddingUniform = 0`** (`layout` adds height only when explicitly set). Compact recipe (Step 5) sets `padding` = **8** (just enough to keep value/label off accent bar + edge), `layout` = 0 → budget inner padding 8, not 12.

Same cascade as other props (visual `objects` → custom theme `cardVisual.*` → custom theme `*.*` → base theme).

**Custom theme** JSON:
- `textClasses.callout.fontSize` → default `value_fontSize`
- `visualStyles.*.*.padding.top/bottom` → VCO padding override
- `visualStyles.*.*.border.show` + `.width` → border contribution
- `visualStyles.cardVisual.*.spacing.verticalSpacing` → verticalSpacing override

**Visual** JSON per-card overrides:
- `objects.value.fontSize`, `objects.label.fontSize`
- `visualContainerObjects.padding.top/bottom`
- `visualContainerObjects.border.show/width`
- `visualContainerObjects.title.show/fontSize`
- `visualContainerObjects.spacing.spaceBelowTitleArea`

Resolve all effective vals before Step 3.

### Step 3: Verify no clipping

Anatomy (top → bottom):

```
┌──────────────────────────────────────────────────────────┐
│ VCO border (top)                                         │ border_width
├──────────────────────────────────────────────────────────┤
│ VCO padding (top)                                        │ padding_top
├──────────────────────────────────────────────────────────┤
│ Title text (if shown)                                    │ render(title_fontSize)
│ Space below title                                        │ spaceBelowTitleArea
├──────────────────────────────────────────────────────────┤
│ Content padding (top)                                    │ content_padding_top
│ Value text: "283K"                                       │ render(value_fontSize)
│ verticalSpacing                                          │ spacing.verticalSpacing
│ Label text: "Sum of Profit"                              │ render(label_fontSize)
│ Content padding (bottom)                                 │ content_padding_bottom
├──────────────────────────────────────────────────────────┤
│ VCO padding (bottom)                                     │ padding_bottom
├──────────────────────────────────────────────────────────┤
│ VCO border (bottom)                                      │ border_width
└──────────────────────────────────────────────────────────┘
```

Key facts:
- **Always reserve label height** = `render(max(label,12))` → label font < 12pt still gets ≥12pt room; keeps card row same height. Only single standalone value-only card (`label.show=false`) may drop it.
- **Content padding** from 2 objects, each uniform/individual:
  - `objects.padding`: `paddingIndividual=true` → per-side vals, else `paddingUniform`
  - `objects.layout`: `paddingIndividual=true` → `topOuterMargin`/`bottomOuterMargin`, else `paddingUniform`
- **VCO padding** (`visualContainerObjects.padding`): `top`/`bottom`/`left`/`right`
- **verticalSpacing**: `objects.spacing` or `visualContainerObjects.spacing`
- **calloutSize** (`objects.layout.calloutSize`): % that may scale content area; runtime default unverified.

```
render(fs) = ceil(fs × 1.5)

# Resolve content padding from cascade:
# - padding object: paddingUniform (or paddingTop/paddingBottom if paddingIndividual=true)
# - layout object: paddingUniform (or topOuterMargin/bottomOuterMargin if paddingIndividual=true)
content_padding_top    = padding_obj_top + layout_obj_top
content_padding_bottom = padding_obj_bottom + layout_obj_bottom

required_height = border_width × 2
                + padding_top + padding_bottom
                + (render(title_fontSize) + spaceBelowTitleArea) × title_visible
                + content_padding_top + content_padding_bottom
                + render(value_fontSize)
                + verticalSpacing
                + render(effective_label_fontSize)
                + accentBar_width × accentBar_top_or_bottom

effective_label_fontSize = max(explicit_label_fontSize, 12)

Constraint: required_height ≤ position.height
```

### Step 4: Width considerations

Width overflow → ellipsis ("..."), not clipping; less severe. Horizontal consumers:

- VCO padding left/right (`visualContainerObjects.padding`)
- Content padding left/right (`objects.padding` + `objects.layout`, same uniform/individual logic)
- Border width (left + right)
- Accent bar width (if left/right)

Ellipsis → increase `position.width` or reduce `value_font_size`. Unknown display format → assume **5 chars**.

### Step 5: Apply in PBIR

Recipe: `objects.padding.paddingUniform` = **8**, `objects.layout.paddingUniform` = **0** → trims built-in ≈12 inner padding (compact) while keeping value/label off accent bar + edge. VCO padding (below) = outer breathing room.

```json
"objects": {
  "value": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<value_font_size>D" } } } }, "selector": { "id": "default" } }],
  "label": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<label_font_size>D" } } } }, "selector": { "id": "default" } }],
  "padding": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "8D" } } } }, "selector": { "id": "default" } }],
  "layout": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "0D" } } } }, "selector": { "id": "default" } }]
},
"visualContainerObjects": {
  "padding": [{
    "properties": {
      "top": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } },
      "bottom": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } },
      "left": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } },
      "right": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } }
    },
    "selector": { "id": "default" }
  }],
  "spacing": [{
    "properties": {
      "customizeSpacing": { "expr": { "Literal": { "Value": "true" } } },
      "verticalSpacing": { "expr": { "Literal": { "Value": "2D" } } }
    },
    "selector": { "id": "default" }
  }]
}
```

### Default values (cascade resolution)

Priority: visual `objects` → custom theme `cardVisual.*` → custom theme `*.*` → base theme.

| Variable | Source | Notes |
|----------|--------|-------|
| `value_fontSize` | `textClasses.callout.fontSize` | Override: `objects.value.fontSize` (id selector) |
| `label_fontSize` | `textClasses.label.fontSize` | Override: `objects.label.fontSize` (id selector) |
| `padding_top/bottom/left/right` | `visualContainerObjects.padding` | VCO padding around whole visual |
| `padding` object | `objects.padding` (id selector) | `paddingUniform` or individual `paddingTop/Bottom/Left/Right` |
| `layout` object | `objects.layout` (id selector) | `paddingUniform` or individual `topOuterMargin/bottomOuterMargin` |
| `verticalSpacing` | `objects.spacing` (id selector) | Value↔label gap |
| `spaceBelowTitleArea` | `visualContainerObjects.spacing` | Gap below title |
| `calloutSize` | `objects.layout.calloutSize` | %; runtime default unverified |
| `title_fontSize` | `visualContainerObjects.title` | When title shown |
| `border_width` | `visualContainerObjects.border` | Only when `border.show=true` |
| `accentBar_width` | `objects.accentBar` (id selector) | Only when `accentBar.show=true` |

> Always read report's base theme (`StaticResources/SharedResources/BaseThemes/*.json`) for authoritative defaults; don't assume hardcoded constants.

### Worked examples

Compact recipe (Step 5): `padding.paddingUniform=8`, `layout.paddingUniform=0`, `verticalSpacing=2`, VCO padding top/bottom=8, label ≥12pt. Example 1 = recipe skipped (≈12 built-in inner padding + added `layout`).

**Example 1 — recipe skipped: built-in padding ≈12 plus an added layout=12 (FAILS):**
```
content_padding = (12 padding + 12 layout) × 2 sides = 48
required_height = 8+8 + 48 + ceil(20×1.5) + 2 + ceil(12×1.5)
               = 16 + 48 + 30 + 2 + 18 = 114
→ 114 > 82 → CLIPS!

Fix — apply the Step 5 recipe (padding=8, layout=0):
content_padding = (8 + 0) × 2 = 16
required_height = 16 + 16 + 30 + 2 + 18 = 82   → fits an 82px card
```

**Example 2 — with title and accent bar:**
```
title_area = render(title_fontSize) + spaceBelowTitleArea
required_height = border + VCO_padding + title_area + content_padding
               + render(value) + verticalSpacing + render(label) + accentBar
```

**Example 3 — custom VCO padding=4, border=2, value=32/label=14:**
```
content_padding = (8 padding + 0 layout) × 2 = 16
required_height = 2×2 + 4+4 + 16 + ceil(32×1.5) + 2 + ceil(14×1.5)
               = 4 + 8 + 16 + 48 + 2 + 21 = 99
→ use h ≥ 100
```

#### Quick-reference safe dimensions

Compact recipe (`padding.paddingUniform=8`, `layout.paddingUniform=0`, VCO padding=8, `verticalSpacing=2`, label=12pt, no title/border):

| value.fontSize | Min height |
|----------------|------------|
| 20 | 82 |
| 24 | 88 |
| 28 | 94 |
| 32 | 100 |
| 36 | 106 |
| 40 | 112 |
| 45 | 120 |

Title → + `render(title_fontSize) + spaceBelowTitleArea`. Reference/delta line → +~16px. Custom VCO padding=4 → −**8px**.

> **True minimums** for compact recipe (smallest unclipped value + label); Step 1 sets height to this → compact by construction.

---

## Card Sizing Anti-Patterns

| ❌ Anti-pattern | ✅ Do instead |
|----------------|--------------|
| Hardcoding card height (e.g. `height: 80`) | Generate via Step 1 formula (content min for derived fonts) |
| Leaving ≈12 built-in inner padding, or adding `layout` padding | Step 5 recipe: `objects.padding.paddingUniform=8`, `objects.layout.paddingUniform=0` |
| Growing height to stop label clipping | Trim inner padding to 8; height then = content |
| Inner padding 0 to save space | Keep 8; at 0 value/label touch accent bar + edge |
| Quoting numeric `position` values (`"height": "80"`) | Use raw numbers (`"height": 82`) |

---
