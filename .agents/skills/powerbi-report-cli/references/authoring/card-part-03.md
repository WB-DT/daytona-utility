# Card Visual Authoring Guide - Part 3

## Contents

- [Key Formatting Rules](#key-formatting-rules)
  - [Instance selectors required](#instance-selectors-required)
  - [Remove the internal border](#remove-the-internal-border)
  - [Override the category label text](#override-the-category-label-text)
  - [Accent bar](#accent-bar)
- [Multi-Value Formatting](#multi-value-formatting)
  - [cardCalloutArea](#cardcalloutarea)
  - [layout (gridlines between callouts)](#layout-gridlines-between-callouts)
  - [divider](#divider)
- [When to Consolidate vs. Keep Separate](#when-to-consolidate-vs-keep-separate)
- [Theme Approach](#theme-approach)
- [Discovering Properties](#discovering-properties)
- [References](#references)


Continuation of `card.md`; open directly from skill reference index.

## Key Formatting Rules

### Instance selectors required

Most `cardVisual` objects req `selector: { "id": "default" }`; w/o it props silently fail.

Need `id` selector: `value`, `label`, `accentBar`, `outline`, `padding`, `spacing`, `divider`, `fillCustom`, `shadowCustom`, `glowCustom`, `image`, `layout`, `referenceLabelTitle`, `referenceLabelValue`, `referenceLabelDetail`.

**NO** selector: `cardCalloutArea`, `referenceLabel`, `referenceLabelLayout`.

### Remove the internal border

`outline` = internal rectangular border inside card. Remove (recommended):

```json
"outline": [{
  "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } },
  "selector": { "id": "default" }
}]
```

> ⚠️ Does **NOT** cascade from theme `visualStyles`; MUST set per-visual. Outer container border (VCO `border`) is separate + does cascade.

### Override the category label text

Default = raw model measure name. Override w/ `label.text`:

```json
"label": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "text": { "expr": { "Literal": { "Value": "'Total Revenue'" } } }
  },
  "selector": { "id": "default" }
}]
```


### Accent bar

Colored edge bar; color = card's palette accent:

```json
"accentBar": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "position": { "expr": { "Literal": { "Value": "'Left'" } } },
    "width": { "expr": { "Literal": { "Value": "4D" } } },
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0072B2'" } } } } }
  },
  "selector": { "id": "default" }
}]
```

> **Tip:** w/ accent bar: VCO `padding` all 0 → bar spans full height; `layout` outer margins all 0 → bar flush w/ border; `padding` `topMargin: 0L`, `bottomMargin: 0L` (content tight to top), `leftMargin: 12L` (room from bar), `rightMargin: 8L`.

---

## Multi-Value Formatting

Effective only w/ **≥2** measures in `Data`; on single-value cards validate but no visible effect.

### cardCalloutArea

Per-callout tile styling: padding, corner radius, background fill. **No** `id` selector.

```json
"cardCalloutArea": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "paddingUniform": { "expr": { "Literal": { "Value": "8L" } } },
    "rectangleRoundedCurve": { "expr": { "Literal": { "Value": "6L" } } },
    "backgroundFillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#F5F5F5'" } } } } },
    "backgroundTransparency": { "expr": { "Literal": { "Value": "0D" } } }
  }
}]
```

### layout (gridlines between callouts)

Vertical separators between callout tiles. Use `layout`: `cardVisual` `grid` object validates but does **not** render inter-callout separators in Desktop. Working path = `layout` w/ `style: "Table"` + `customizeLines: true` → unlocks `gridline*` props below.

```json
"layout": [{
  "properties": {
    "style": { "expr": { "Literal": { "Value": "'Table'" } } },
    "customizeLines": { "expr": { "Literal": { "Value": "true" } } },
    "gridlineWidth": { "expr": { "Literal": { "Value": "1D" } } },
    "gridlineColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E0E0E0'" } } } } },
    "gridlineTransparency": { "expr": { "Literal": { "Value": "0D" } } },
    "gridlineStyle": { "expr": { "Literal": { "Value": "'solid'" } } }
  },
  "selector": { "id": "default" }
}]
```

### divider

Horizontal line between value + label per callout. Props prefixed `divider*` (unprefixed `width/color/style/...` belong to visual-container `divider`, not `cardVisual`'s own).

```json
"divider": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "dividerWidth": { "expr": { "Literal": { "Value": "1D" } } },
    "dividerColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E0E0E0'" } } } } },
    "dividerTransparency": { "expr": { "Literal": { "Value": "0D" } } },
    "dividerLineStyle": { "expr": { "Literal": { "Value": "'solid'" } } },
    "dividerIgnorePadding": { "expr": { "Literal": { "Value": "true" } } }
  },
  "selector": { "id": "default" }
}]
```

> **Note:** `value` + `label` formatting (font, size, color, alignment) applies uniformly to all callouts; can't style individual callouts in same multi-value card.

---

## When to Consolidate vs. Keep Separate

**Default: always one multi-value `cardVisual`** for multiple KPIs, all measures as `Data` projections. Do **not** create separate single-value cards per metric unless user explicitly needs per-card styling differences:
- Per-card accent bar colors
- Different background colors / conditional formatting per metric
- Different font sizes per metric (e.g. one larger hero card)
- Individual card click/drill-through behavior

---

## Theme Approach

Report-wide `cardVisual` defaults via theme `visualStyles` (plain JSON, not PBIR `expr` wrappers):

```json
"cardVisual": {
  "*": {
    "value": [{ "bold": true, "$id": "default" }],
    "label": [{ "show": true, "$id": "default" }],
    "cardCalloutArea": [{ "paddingUniform": 0 }],
    "border": [{ "show": true, "color": { "solid": { "color": "#E8E8E8" } }, "radius": 8 }],
    "title": [{ "show": false }],
    "spacing": [{ "verticalSpacing": -6 }],
    "padding": [{ "top": 0, "bottom": 0, "left": 0, "right": 0 }]
  }
}
```

> ⚠️ `outline`, `accentBar`, `layout`, visual-level `padding` (w/ `leftMargin` etc.), `value.fontColor`, `label.text` do **NOT** cascade from theme; MUST set per-visual.
>
> **VCO mixing caveat**: setting ANY VCO prop per-visual (background, border, visualHeader) → also set `padding` per-visual in same `visualContainerObjects` block; else PBI may reset padding to default (~5px) instead of theme.

**Layout outer margins**: remove border↔content gap (accent bar flush) → `layout` w/ `id: "default"`:

```json
"layout": [{
  "properties": {
    "topOuterMargin": { "expr": { "Literal": { "Value": "0L" } } },
    "bottomOuterMargin": { "expr": { "Literal": { "Value": "0L" } } },
    "leftOuterMargin": { "expr": { "Literal": { "Value": "0L" } } },
    "rightOuterMargin": { "expr": { "Literal": { "Value": "0L" } } },
    "paddingUniform": { "expr": { "Literal": { "Value": "0L" } } }
  },
  "selector": { "id": "default" }
}]
```

---

## Discovering Properties

```bash
# List all formatting objects for cardVisual
powerbi-report-author formatting list-objects cardVisual

# Inspect a specific object
powerbi-report-author formatting describe-object cardVisual value
powerbi-report-author formatting describe-object cardVisual accentBar
powerbi-report-author formatting describe-object cardVisual outline
powerbi-report-author formatting describe-object cardVisual referenceLabel

# Search across all objects for a property
powerbi-report-author formatting search cardVisual "padding|margin"
```

---

## References

- `formatting.md`, section `selectors-targeting-specific-data`: id selector pattern
- `theming.md`, section `6-visual-styles-visualstyles`: theme defaults
