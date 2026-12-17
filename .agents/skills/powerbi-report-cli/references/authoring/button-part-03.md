# Button Visual Authoring Guide - Part 3

## Contents

- [Hover State Example](#hover-state-example)
- [Common Patterns](#common-patterns)
  - [Back button](#back-button)
  - [Navigation bar (multiple page buttons)](#navigation-bar-multiple-page-buttons)
  - [Reset/Clear button](#resetclear-button)
  - [Drillthrough button](#drillthrough-button)
- [Anti-Patterns](#anti-patterns)


Continuation of `button.md`; open directly from skill reference index.

## Hover State Example

Fill color change on hover:

```json
{
  "$schema": "<copy from existing visual>",
  "name": "<20hexchars>",
  "position": { "x": 40, "y": 600, "z": 1000, "height": 48, "width": 150, "tabOrder": 1000 },
  "visual": {
    "visualType": "actionButton",
    "objects": {
      "text": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        { "properties": { "text": { "expr": { "Literal": { "Value": "'Click Me'" } } }, "fontSize": { "expr": { "Literal": { "Value": "12D" } } }, "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } }, "horizontalAlignment": { "expr": { "Literal": { "Value": "'center'" } } } }, "selector": { "id": "default" } },
        { "properties": { "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } } }, "selector": { "id": "hover" } }
      ],
      "icon": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } },
        { "properties": { "shapeType": { "expr": { "Literal": { "Value": "'rightArrow'" } } }, "placement": { "expr": { "Literal": { "Value": "'left'" } } } }, "selector": { "id": "default" } }
      ],
      "fill": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0078D4'" } } } } } }, "selector": { "id": "default" } },
        { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#005A9E'" } } } } } }, "selector": { "id": "hover" } }
      ],
      "outline": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } }
      ],
      "shape": [
        { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'rectangleRounded'" } } }, "roundEdge": { "expr": { "Literal": { "Value": "8L" } } } } },
        { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'rectangleRounded'" } } } }, "selector": { "id": "default" } }
      ]
    },
    "visualContainerObjects": {
      "background": [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ],
      "border":     [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ],
      "visualLink": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } }, "type": { "expr": { "Literal": { "Value": "'Back'" } } } } }
      ]
    },
    "drillFilterOtherVisuals": true
  },
  "howCreated": "InsertVisualButton"
}
```

---

## Common Patterns

### Back button

Every drillthrough target page MUST include `actionButton` whose `visualContainerObjects.visualLink` uses `Back`:

```json
"visualLink": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } },
      "type": { "expr": { "Literal": { "Value": "'Back'" } } }
    }
  }
]
```

Returns to source page, preserving drillthrough nav behavior. Validate: navigate to target from selected source data point → click Back.

### Navigation bar (multiple page buttons)

One `actionButton` per page, horizontal. `PageNavigation` type; each targets different `navigationSection` (page ID).

### Reset/Clear button

```json
"visualLink": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "type": { "expr": { "Literal": { "Value": "'ClearAllSlicers'" } } },
    "tooltip": { "expr": { "Literal": { "Value": "'Clear all slicers on this page'" } } }
  }
}]
```

### Drillthrough button

Place on page w/ cross-filter context; click → drillthrough target page w/ current filter context:

```json
"visualLink": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "type": { "expr": { "Literal": { "Value": "'Drillthrough'" } } },
    "drillthroughSection": { "expr": { "Literal": { "Value": "'<drillthrough_page_id>'" } } }
  }
}]
```

---

## Anti-Patterns

| Pitfall | Consequence | Fix |
|---------|-------------|-----|
| `show` + styling in one selectored entry | Renders defaults (no fill/text/icon styling) | Dual-entry: `show` unselectored, styling selectored |
| `shape` as single selector-less entry | Validates; Desktop renders **flat rectangle** ignoring `tileShape` | Add 2nd `{ "properties": { "tileShape": … }, "selector": { "id": "default" } }` entry (see Shape Options) |
| Shape geometry params in `default`-selector entry | ≠ Power BI serialization; may not round-trip | Geometry in no-selector Entry 1; `default` entry = `tileShape` only |
| `tileShape: 'line'` | Near-invisible thin rule; **crashes Desktop format pane** (`transformDropdowns` TypeError) on select | Never use `'line'` (phantom enum, not in Desktop); any other CLI `tileShape` |
| Custom icon via inline `data:` URI in `image.url` | May author + validate (schema checks skipped when unreachable) but can fail to render / destabilize Desktop | Register raster under `StaticResources/RegisteredResources/` + `resourcePackages`, point `image.url` at it; prefer built-in `shapeType` glyph |
| `{ "metadata": "default" }` instead of `{ "id": "default" }` | Selector unrecognized → formatting silently dropped | Always `{ "id": "<state>" }` |
| Omitting `visualLink.show: true` | Action never fires on click | Always `show: true` in `visualLink` props |
| `icon.show: false` in selectored entry | Icon still shows in some states | `icon.show` in first unselectored entry |
| `shape` where button states/semantics req | Shapes support actions (incl. field-value Web URLs) but lack hover/selected/disabled states + button semantics | `actionButton` when those matter; shared selectorless `visualLink` contract when shape action intentional |
| Color prop bound to measure missing from model or returning non-color | Desktop **errors visual** (grey "See details" ⊗ overlay) w/ field-error indicator | Measure must exist + return valid text color (name, `#hex`, `rgb()`, `hsl()`); field value itself **is** supported; see Conditional Formatting |
| Button too small, or `verticalAlignment` to center label | Label clips (no scroll/shrink); default white container box → inset fill; `text.verticalAlignment` **ignored** | Size `width`/`height` from label per Button Sizing & Placement; Step 3 contract (disable `visualContainerObjects.background`+`border`, `tileShape: 'rectangleRounded'` not `pill`, icon `placement: 'left'`). Do **not** rely on `verticalAlignment` or shrink height (clips) |
| Forgetting `drillFilterOtherVisuals: true` | May affect cross-filtering | Include in `visual` object |
