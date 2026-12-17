# Card Visual Authoring Guide

## Contents

- [Single-Value Template](#single-value-template)
- [Multi-Value Template](#multi-value-template)


Cards (`cardVisual`) = one or more headline metrics. `card` + `multiRowCard` (legacy) deprecated → always `cardVisual`.

- `card-part-02.md`: Card Sizing (Required)
- `card-part-03.md`: Key Formatting Rules, Multi-Value Formatting, When to Consolidate vs. Keep Separate, Theme Approach, Discovering Properties, References

---

## Single-Value Template

> ⚠️ **Role name is `Data`, not `Fields`.** Only valid `cardVisual` `queryState` key = `"Data"`. `"Fields"` (legacy `card` role) → renders empty (Desktop can't resolve binding). Validator: `Unknown role "Fields"` + `Required role "Data" missing`.

`Data` accepts ≥1 measures. Single headline KPI:

> **All sizing vals MUST be computed dynamically** from canvas height via Card Sizing Formula (`card-part-02.md`). Do not hardcode height, padding, font sizes; derive from `page.json → height`.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 24, "y": 56, "z": 1000, "height": <target_card_height>, "width": 296, "tabOrder": 1000 },
  "visual": {
    "visualType": "cardVisual",
    "query": {
      "queryState": {
        "Data": {
          "projections": [{
            "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Measure>" } },
            "queryRef": "<Table>.<Measure>",
            "nativeQueryRef": "<Measure>"
          }]
        }
      }
    },
    "objects": {
      "value": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<value_font_size>D" } } } }, "selector": { "id": "default" } }],
      "label": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<label_font_size>D" } } } }, "selector": { "id": "default" } }],
      "padding": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "8D" } } } }, "selector": { "id": "default" } }],
      "layout": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "0D" } } } }, "selector": { "id": "default" } }]
    },
    "visualContainerObjects": {
      "padding": [{ "properties": { "top": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } }, "bottom": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } }, "left": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } }, "right": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } } }, "selector": { "id": "default" } }],
      "spacing": [{ "properties": { "customizeSpacing": { "expr": { "Literal": { "Value": "true" } } }, "verticalSpacing": { "expr": { "Literal": { "Value": "2D" } } } }, "selector": { "id": "default" } }]
    }
  }
}
```

---

## Multi-Value Template

> **Default for multiple related KPIs:** user asks 2–5 related KPIs in one row (e.g. "Sales, Profit, Units, Gross Margin") → **one** multi-value `cardVisual`, all measures as `Data` projections. Do **not** create separate single-value cards unless user explicitly needs per-card styling differences (see When to Consolidate vs. Keep Separate, `card-part-03.md`).

Multiple `Data` projections → horizontal row of callouts in one visual. Use instead of side-by-side single-value cards sharing same container styling.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 24, "y": 56, "z": 1000, "height": <target_card_height>, "width": 900, "tabOrder": 1000 },
  "visual": {
    "visualType": "cardVisual",
    "query": {
      "queryState": {
        "Data": {
          "projections": [
            {
              "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Measure1>" } },
              "queryRef": "<Table>.<Measure1>",
              "nativeQueryRef": "<Measure1>"
            },
            {
              "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Measure2>" } },
              "queryRef": "<Table>.<Measure2>",
              "nativeQueryRef": "<Measure2>"
            },
            {
              "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Measure3>" } },
              "queryRef": "<Table>.<Measure3>",
              "nativeQueryRef": "<Measure3>"
            }
          ]
        }
      }
    },
    "objects": {
      "value": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<value_font_size>D" } } } }, "selector": { "id": "default" } }],
      "label": [{ "properties": { "fontSize": { "expr": { "Literal": { "Value": "<label_font_size>D" } } } }, "selector": { "id": "default" } }],
      "padding": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "8D" } } } }, "selector": { "id": "default" } }],
      "layout": [{ "properties": { "paddingUniform": { "expr": { "Literal": { "Value": "0D" } } } }, "selector": { "id": "default" } }]
    },
    "visualContainerObjects": {
      "padding": [{ "properties": { "top": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } }, "bottom": { "expr": { "Literal": { "Value": "<vertical_padding>D" } } }, "left": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } }, "right": { "expr": { "Literal": { "Value": "<horizontal_padding>D" } } } }, "selector": { "id": "default" } }],
      "spacing": [{ "properties": { "customizeSpacing": { "expr": { "Literal": { "Value": "true" } } }, "verticalSpacing": { "expr": { "Literal": { "Value": "2D" } } } }, "selector": { "id": "default" } }]
    }
  }
}
```

> **Sizing tip:** ~250–300 px width per callout; 3 measures → 900 px.

---
