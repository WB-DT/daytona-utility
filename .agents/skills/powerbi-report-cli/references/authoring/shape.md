# Shape Visual

## Contents

- [Basic Example (Rectangle Divider)](#basic-example-rectangle-divider)
- [Container Shapes](#container-shapes)
- [Available Shapes and Formatting](#available-shapes-and-formatting)
  - [Rotation](#rotation)
- [Conditional Formatting (Data-Driven Color)](#conditional-formatting-data-driven-color)
- [Shape Text Caveat](#shape-text-caveat)
- [Complete Example (Arrow with All Formatting)](#complete-example-arrow-with-all-formatting)


<!-- TOC -->
- [Basic Example (Rectangle Divider)](#basic-example-rectangle-divider)
- [Container Shapes](#container-shapes)
- [Available Shapes and Formatting](#available-shapes-and-formatting)
- [Shape Text Caveat](#shape-text-caveat)
- [Complete Example (Arrow with All Formatting)](#complete-example-arrow-with-all-formatting)
<!-- /TOC -->

`shape` → decorative non-data elements: dividers, accent lines, colored bars. Respects small dimensions exactly (textbox ≠: min rendered height ~24px, see § Rotation note).

## Basic Example (Rectangle Divider)

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 0, "y": 50, "z": 10001, "height": 4, "width": 1280, "tabOrder": 1 },
  "visual": {
    "visualType": "shape",
    "objects": {
      "shape": [{ "properties": { "tileShape": { "expr": { "Literal": { "Value": "'rectangle'" } } } } }],
      "fill": [{
        "properties": {
          "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } },
          "transparency": { "expr": { "Literal": { "Value": "0D" } } }
        },
        "selector": { "id": "default" }
      }],
      "outline": [{
        "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } },
        "selector": { "id": "default" }
      }]
    },
    "visualContainerObjects": {
      "background": [{ "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } }],
      "border": [{ "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } }],
      "padding": [{ "properties": {
        "top": { "expr": { "Literal": { "Value": "0D" } } },
        "bottom": { "expr": { "Literal": { "Value": "0D" } } },
        "left": { "expr": { "Literal": { "Value": "0D" } } },
        "right": { "expr": { "Literal": { "Value": "0D" } } }
      } }]
    }
  }
}
```

> **Tip:** padding 0 + hide background/border → shape fills position exactly (key for thin dividers).

## Container Shapes

Shape as **layout container** (nav bar, header strip, grouping rect behind visuals) → fill color + transparency **match reference image**; layered text/visuals stay readable:

1. **Reference shows visible colored container** (dark header bar, blue accent strip) → `fillColor` = reference color, `transparency` = `0D` (or matching opacity). Container `z: 0`, content on top higher `z`.
2. **Container invisible** (= page bg color, or grouping only) → omit shape or `transparency` = `100D`.
3. **Page background already provides color** → container unnecessary; skip (avoids layering issues).

> **⚠️ Always set explicit `fontColor` on shape text:** `text.show: true` → always explicit `fontColor` in `{ selector: { id: "default" } }` text entry. Else inherits theme foreground → may not contrast w/ `fill` after theme switch (e.g. white pill button on light canvas → invisible). Most-missed prop in re-theming: bulk hex-replace updates existing colors only, not missing ones.

```json
// Visible container (e.g., dark header bar on a black page)
"fill": [{
  "properties": {
    "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1E1E1E'" } } } } },
    "transparency": { "expr": { "Literal": { "Value": "0D" } } }
  },
  "selector": { "id": "default" }
}]
```

> **⚠️ Text contrast pitfall:** `transparency` = `100D` → shape invisible. Layered content colored = **page canvas bg** (not shape) → unreadable. E.g. white canvas + blue container + white text → 100% transparent shape = white on white. Always verify text contrasts w/ whatever is visible behind it after transparency.
>
> **⚠️ Don't add unnecessary shapes:** recreating layout from reference image → check if page bg already gives needed color. Black page w/ content directly on it → set page `background.color`, place visuals directly; no redundant container shape (blocks content / layering issues).

## Available Shapes and Formatting

Discover shape types (`tileShape` enum) + shape-specific geometry params:

```bash
powerbi-report-author formatting list-objects shape
powerbi-report-author formatting describe-object shape <object>
```

Selector + Show placement per object:

- `fill`, `outline` → single `{ "id": "default" }` entry, incl. `show`.
- `text`, `shadow`, `glow` → `show` in selectorless entry; bound/style props in separate `{ "id": "default" }` entry. Desktop ignores `text.show` stored only in selected entry.

CLI marks objects needing `id` selector: `(selector: default)` in `powerbi-report-author formatting list-objects` output, `_selectorHint` in `powerbi-report-author formatting describe-object` output.

### Rotation

`rotation` = **only** shape object w/o selector. Three independent angles:

```json
"rotation": [{
  "properties": {
    "shapeAngle": { "expr": { "Literal": { "Value": "78L" } } },
    "angle": { "expr": { "Literal": { "Value": "136D" } } },
    "textAngle": { "expr": { "Literal": { "Value": "92L" } } }
  }
}]
```

- `shapeAngle` (integer L) — shape geometry
- `angle` (numeric D) — entire visual container
- `textAngle` (integer L) — text label independently

> **⚠️ Textbox minimum height:** never use textbox as thin decorative line; Desktop enforces ~24px min rendered height regardless of `position` `height` → use shape.

## Conditional Formatting (Data-Driven Color)

Shape color props + text label (`text.text`) support data-driven formatting. Supported props, styles (field value / rules / gradient), selector reqs, limits, examples:
conditional-formatting.md § Buttons and shapes (see `conditional-formatting-part-03.md`, section `buttons-and-shapes`).

## Shape Text Caveat

Shape `text` can validate yet fail to render reliably in Desktop for prominent page titles/headers. Visible page titles → `textbox` w/ native `paragraphs` array (`textbox.md`); separate `shape` behind only for title panel, accent bar, bg container.

Shape text = simple labels only, after screenshot confirms visible. Always explicit `fontColor` + verify contrast vs rendered fill/bg.

## Complete Example (Arrow with All Formatting)

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 100, "y": 290, "z": 1, "height": 300, "width": 280, "tabOrder": 1 },
  "visual": {
    "visualType": "shape",
    "objects": {
      "shape": [{
        "properties": {
          "tileShape": { "expr": { "Literal": { "Value": "'arrow'" } } },
          "roundEdge": { "expr": { "Literal": { "Value": "6L" } } },
          "arrowheadSize": { "expr": { "Literal": { "Value": "51L" } } },
          "arrowStemWidth": { "expr": { "Literal": { "Value": "13L" } } }
        }
      }],
      "rotation": [{
        "properties": {
          "shapeAngle": { "expr": { "Literal": { "Value": "78L" } } },
          "angle": { "expr": { "Literal": { "Value": "136D" } } },
          "textAngle": { "expr": { "Literal": { "Value": "92L" } } }
        }
      }],
      "fill": [{
        "properties": {
          "fillColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 8, "Percent": 0.2 } } } } },
          "transparency": { "expr": { "Literal": { "Value": "22D" } } }
        },
        "selector": { "id": "default" }
      }],
      "outline": [{
        "properties": {
          "lineColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 6, "Percent": 0 } } } } },
          "weight": { "expr": { "Literal": { "Value": "4D" } } },
          "transparency": { "expr": { "Literal": { "Value": "22D" } } }
        },
        "selector": { "id": "default" }
      }],
      "text": [
        {
          "properties": {
            "show": { "expr": { "Literal": { "Value": "true" } } }
          }
        },
        {
          "properties": {
            "text": { "expr": { "Literal": { "Value": "'Arrow Shape Visual'" } } },
            "fontFamily": { "expr": { "Literal": { "Value": "'Georgia'" } } },
            "fontSize": { "expr": { "Literal": { "Value": "8D" } } },
            "bold": { "expr": { "Literal": { "Value": "true" } } },
            "fontColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 7, "Percent": 0.2 } } } } },
            "horizontalAlignment": { "expr": { "Literal": { "Value": "'right'" } } },
            "verticalAlignment": { "expr": { "Literal": { "Value": "'middle'" } } },
            "topMargin": { "expr": { "Literal": { "Value": "9L" } } },
            "leftMargin": { "expr": { "Literal": { "Value": "6L" } } },
            "rightMargin": { "expr": { "Literal": { "Value": "5L" } } },
            "bottomMargin": { "expr": { "Literal": { "Value": "4L" } } }
          },
          "selector": { "id": "default" }
        }
      ],
      "shadow": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        {
          "properties": {
            "color": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 4, "Percent": 0 } } } } },
            "transparency": { "expr": { "Literal": { "Value": "18D" } } },
            "shadowBlur": { "expr": { "Literal": { "Value": "55D" } } },
            "shadowPositionPreset": { "expr": { "Literal": { "Value": "'topRight'" } } }
          },
          "selector": { "id": "default" }
        }
      ],
      "glow": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        {
          "properties": {
            "color": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 7, "Percent": 0.6 } } } } },
            "transparency": { "expr": { "Literal": { "Value": "20D" } } }
          },
          "selector": { "id": "default" }
        }
      ]
    },
    "visualContainerObjects": {
      "title": [{
        "properties": {
          "show": { "expr": { "Literal": { "Value": "true" } } },
          "text": { "expr": { "Literal": { "Value": "'Arrow Visual'" } } },
          "heading": { "expr": { "Literal": { "Value": "'Heading3'" } } },
          "italic": { "expr": { "Literal": { "Value": "true" } } },
          "fontColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 5, "Percent": 0.2 } } } } },
          "background": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 4, "Percent": 0.6 } } } } },
          "alignment": { "expr": { "Literal": { "Value": "'center'" } } }
        }
      }],
      "subTitle": [{
        "properties": {
          "show": { "expr": { "Literal": { "Value": "true" } } },
          "text": { "expr": { "Literal": { "Value": "'Arrow Visual'" } } },
          "alignment": { "expr": { "Literal": { "Value": "'center'" } } }
        }
      }],
      "divider": [{
        "properties": {
          "show": { "expr": { "Literal": { "Value": "true" } } },
          "color": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 8, "Percent": -0.5 } } } } },
          "style": { "expr": { "Literal": { "Value": "'dashed'" } } },
          "width": { "expr": { "Literal": { "Value": "2D" } } }
        }
      }],
      "spacing": [{
        "properties": {
          "customizeSpacing": { "expr": { "Literal": { "Value": "false" } } },
          "verticalSpacing": { "expr": { "Literal": { "Value": "2D" } } }
        }
      }],
      "padding": [{
        "properties": {
          "top": { "expr": { "Literal": { "Value": "5D" } } },
          "left": { "expr": { "Literal": { "Value": "6D" } } },
          "right": { "expr": { "Literal": { "Value": "6D" } } },
          "bottom": { "expr": { "Literal": { "Value": "5D" } } }
        }
      }],
      "lockAspect": [{
        "properties": {
          "show": { "expr": { "Literal": { "Value": "true" } } }
        }
      }],
      "visualLink": [{
        "properties": {
          "show": { "expr": { "Literal": { "Value": "true" } } },
          "tooltip": { "expr": { "Literal": { "Value": "'Arrow Visual Type'" } } }
        }
      }]
    },
    "drillFilterOtherVisuals": true
  }
}
```
