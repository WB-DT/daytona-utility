# Conditional Formatting Patterns - Part 6

## Contents

- [Type 3: Icon Sets](#type-3-icon-sets)
  - [Icon name catalog](#icon-name-catalog)
- [Type 4: Data Bars](#type-4-data-bars)
- [Type 5: Web URL](#type-5-web-url)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

## Type 3: Icon Sets

Threshold-based icons beside table/matrix vals: `icon` prop in `values` array entry w/ `Conditional.Cases[]`.

> ⚠️ No `iconRule` / `iconDefinition` prop — don't exist, silently discarded. Icons = same `Conditional.Cases[]` pattern as rules, icon-name literals as `Value`.

> ℹ️ Icon thresholds support same **Number vs Percent** kinds as Type 2 — percent-of-range boundary = identical `RangePercent` `Right` encoding. Percentile unsupported.

**Table/matrix example** (entry in `values` array):

```json
{
  "properties": {
    "icon": {
      "kind": "Icon",
      "layout": {
        "expr": { "Literal": { "Value": "'Before'" } }
      },
      "verticalAlignment": {
        "expr": { "Literal": { "Value": "'Middle'" } }
      },
      "value": {
        "expr": {
          "Conditional": {
            "Cases": [
              {
                "Condition": {
                  "Comparison": {
                    "ComparisonKind": 2,
                    "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                    "Right": { "Literal": { "Value": "1000D" } }
                  }
                },
                "Value": { "Literal": { "Value": "'CircleHigh'" } }
              },
              {
                "Condition": {
                  "Comparison": {
                    "ComparisonKind": 3,
                    "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                    "Right": { "Literal": { "Value": "500D" } }
                  }
                },
                "Value": { "Literal": { "Value": "'CircleLow'" } }
              },
              {
                "Condition": {
                  "Comparison": {
                    "ComparisonKind": 2,
                    "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                    "Right": { "Literal": { "Value": "500D" } }
                  }
                },
                "Value": { "Literal": { "Value": "'CircleMedium'" } }
              }
            ]
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "Sum(Sales.TotalProfit)"
  }
}
```

> Three ordered cases cover every band (`>= 1000` `CircleHigh`, `< 500` `CircleLow`, `>= 500` `CircleMedium`) — no `DefaultValue`. Leave band unformatted → omit its case (no icon).

**Icon property structure:**

| Property | Required | Type | Values |
|----------|----------|------|--------|
| `kind` | ✅ | string | `"Icon"` (always) |
| `value` | ✅ | expr Conditional | `Conditional.Cases[]` w/ icon name literals |
| `layout` | optional | expr literal | `"Before"` (default), `"After"`, `"IconOnly"` (hide value) |
| `verticalAlignment` | optional | expr literal | `"Top"`, `"Middle"` (default), `"Bottom"` |

### Icon name catalog

Use as `Value: { Literal: { Value: "'<name>'" } }`:

| Family | Icons (high → low / full → empty) |
|--------|-----------------------------------|
| Circles (3-state) | `CircleHigh` · `CircleMedium` · `CircleLow` |
| Circles (4-state) | `CircleHigh` · `CircleMedium` · `4CircleMedium2` · `4CircleLow` |
| Circle fill | `CircleFilled` · `Circle75` · `CircleHalf` · `Circle25` · `CircleEmpty` |
| Circle pattern | `CircleGreenPatternFill` · `CircleYellowPatternFill` · `CircleRedPatternFill` · `CircleBlackFill` · `CircleGrayPatternFill` · `CirclePurplePatternFill` |
| Circle pattern (black bg) | `CircleGreenBlackBackgroundPatternFill` · `CircleYellowBlackBackgroundPatternFill` · `CircleRedBlackBackgroundPatternFill` |
| Circle pattern (outline) | `CircleGreenBlackOutlinePatternFill` · `CircleYellowBlackOutlinePatternFill` · `CircleRedBlackOutlinePatternFill` |
| Signs | `SignMedium` · `SignLow` |
| Symbols (✓/!/✗) | `SymbolHigh` · `SymbolMedium` · `SymbolLow` |
| Circled symbols | `CircleSymbolHigh` · `CircleSymbolMedium` · `CircleSymbolLow` |
| Triangles | `TriangleHigh` · `TriangleMedium` · `TriangleLow` |
| Colored arrows | `ColoredArrowUp` · `ColoredArrowUpRight` · `ColoredArrowRight` · `ColoredArrowDownRight` · `ColoredArrowDown` |
| Colored arrows (alt) | `ColoredArrowUpRed` · `ColoredArrowDownGreen` |
| Grey arrows | `GreyArrowUp` · `GreyArrowUpRight` · `GreyArrowRight` · `GreyArrowDownRight` · `GreyArrowDown` |
| Traffic lights | `TrafficHigh` · `TrafficMedium` · `TrafficLow` · `TrafficBlackRimmed` |
| Traffic lights (light) | `TrafficHighLight` · `TrafficMediumLight` · `TrafficLowLight` · `TrafficBlackRimmedLight` |
| Flags | `FlagHigh` · `FlagMedium` · `FlagLow` · `FlagBlack` |
| Flag pattern | `FlagGreenPatternFill` · `FlagYellowPatternFill` · `FlagRedPatternFill` |
| Stars | `StarHigh` · `StarMedium` · `StarLow` |
| Stars (light) | `StarHighLight` · `StarMediumLight` |
| Signal bars | `SignalBarFull` · `SignalBarMedium2` · `SignalBarMedium` · `SignalBarLow` · `SignalBarEmpty` |
| Signal bars (colored) | `SignalBarFullColored` · `SignalBarMedium2Colored` · `SignalBarMediumColored` · `SignalBarLowColored` |
| Quadrants | `QuadrantFull` · `Quadrant75` · `Quadrant50` · `Quadrant25` · `QuadrantEmpty` |
| Quadrants (colored) | `QuadrantFullColored` · `Quadrant75Colored` · `Quadrant50Colored` · `Quadrant25Colored` |

> ⚠️ Invalid icon names → Desktop crash ("Unable to find resource"). Only catalog names.

**Selector:** same as rules — tables/matrices req both `data` + `metadata` (measure's queryRef).

## Type 4: Data Bars

In-cell bars for tables/matrices, per-column via metadata selector.

**Entry in `columnFormatting` array (NOT `values`), metadata-only selector:**

> ⚠️ **No `dataViewWildcard` for data bars.** Unlike `values.backColor` / `values.fontColor` / `values.icon`, data bars = column-level. Render w/ `{ "selector": { "metadata": "<queryRef>" } }`; adding `data: [{ "dataViewWildcard": ... }]` → bars disappear.

```json
{
  "properties": {
    "dataBars": {
      "positiveColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } },
      "negativeColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#D64554'" } } } } },
      "axisColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#999999'" } } } } },
      "reverseDirection": { "expr": { "Literal": { "Value": "false" } } },
      "hideText": { "expr": { "Literal": { "Value": "false" } } }
    }
  },
  "selector": { "metadata": "Sales.Revenue" }
}
```

Props: `positiveColor`, `negativeColor`, `axisColor` (fills), `reverseDirection` (bool), `hideText` (bool), `minValue`/`maxValue` (optional numeric scale bounds), `totalMatchingOption` (optional totals enum). Every prop = `Expr` node: `{ "expr": { "Literal": { "Value": "…" } } }` (fills use `solid.color.expr` shape above).

**Optional `minValue` / `maxValue` — fixed axis scale.** Default auto-scale (longest bar = column max). Set both → fixed bounds, bar lengths comparable across refreshes/visuals. Numeric literals `D` suffix:

```json
"dataBars": {
  "minValue": { "expr": { "Literal": { "Value": "0D" } } },
  "maxValue": { "expr": { "Literal": { "Value": "1000D" } } },
  "positiveColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } },
  "negativeColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#D64554'" } } } } },
  "axisColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#999999'" } } } } },
  "reverseDirection": { "expr": { "Literal": { "Value": "false" } } },
  "hideText": { "expr": { "Literal": { "Value": "false" } } }
}
```

Omit both (first example) → auto-scale. Set one → set both.

> **`hideText: true` = dialog "Show bar only".** `false` (default) → number *and* bar; `true` → text hidden, **bar only**. Do not stack `hideText: true` w/ `fontColor` rule/gradient on same column (hidden text → font color invisible).

> ⚠️ **Data bars numeric-only** (`shouldApplyDataBars` requires numeric cell). Rule on text/date column silently ignored, no error.

> **Data-bar totals matching separate.** Own `totalMatchingOption`, independent of `values`-rule `matchingOption`. `Expr`-wrapped integer literal (`L` suffix), same `DataViewWildcardMatchingOption` enum as `dataViewWildcard.matchingOption`: `0` = instances **and** totals, `1` = instances only (**default** when omitted), `2` = totals only. Default → data cells only; add `"totalMatchingOption": { "expr": { "Literal": { "Value": "0L" } } }` inside `dataBars` for total/subtotal rows too (`"2L"` → total rows only). Data-bar selector stays `metadata`-only — totals controlled by this prop, not `dataViewWildcard` selector.

## Type 5: Web URL

Table/matrix cell vals → clickable hyperlinks. Two mechanisms: Web URL data-category fields (`tableEx` + `pivotTable`); `values.webURL` CF (`pivotTable` route). Pick per data + target visual.

**1. Data-category Web URL (no rule to author).** Displayed field **Data Category "Web URL"** (TMDL `dataCategory: WebUrl`) → each val auto-renders as link. **Default: raw URL text as clickable hyperlink** (e.g. `https://bing.com/search?q=...`). Optional compact 🔗 glyph via `urlIcon` boolean — valid on `values`, `columnHeaders`, `rowHeaders`. Glyph **not** default: `urlIcon` off → full URL string; `urlIcon: true` → glyph.

```json
"values": [{ "properties": { "urlIcon": { "expr": { "Literal": { "Value": "true" } } } } }]
```

Field already Web URL data-category → **do not** add `webURL` rule; displayed val wins, rule ignored (phishing-prevention guard).

> **Data-category links include total cell.** Web URL data-category column renders **grand-total / subtotal** cell as link too (e.g. "Total" row showing base URL). Inherent to data category, **not** governed by `matchingOption` (that only controls `webURL` CF rule below). Stop total linking → change field/measure, not CF setting.

**2. `webURL` CF (matrix only; URL field ≠ displayed field).** `pivotTable` when **displayed** column = ordinary text/number (company name, measure) but link target in **separate URL field**. Current `tableEx` contract doesn't expose `values.webURL` → use displayed Web URL data-category field or matrix when separate URL driver req.

> ⚠️ **Key = `webURL` (capital `URL`), on `values` object.** Lowercase `webUrl` silently ignored.

Reqs:
- Object / prop: `values.webURL`.
- Selector: `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }], "metadata": "<displayed column queryRef>" }` — both `data` (InstancesOnly = `1`) + `metadata` (**displayed** column, not URL source) req.
- Value: URL-driving field expression. **Measure** directly; **column** wrapped in `Aggregation` (`Function: 3` = Min), same field-value shape as Type 6: Field-Driven Color.
- Not allowed on displayed column that is itself Web URL data-category column.
- **Not applied to sparkline columns** — skipped.
- **Totals:** `matchingOption: 1` = data cells only. Clickable total/subtotal → `matchingOption: 0` (or `2` totals only) — see Totals, subtotals, and the matrix `total` slot. (**Data-category** Web URL column links total automatically regardless of `matchingOption`.)

Measure-driven URL:

```json
{
  "properties": {
    "webURL": {
      "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Companies" } }, "Property": "WebsiteUrl" } }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "Companies.CompanyName"
  }
}
```

Column-driven URL — `Aggregation` w/ `Function: 3` (Min):

```json
{
  "properties": {
    "webURL": {
      "expr": {
        "Aggregation": {
          "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "Companies" } }, "Property": "WebsiteUrl" } },
          "Function": 3
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "Companies.CompanyName"
  }
}
```

Web URL diagnostics:

| Symptom | Cause | Fix |
|---------|-------|-----|
| Plain text, no link | `metadata` omitted or points at URL source, not displayed column | `metadata` = **displayed** column queryRef + include `dataViewWildcard` `data` entry |
| Rule silently dropped | Lowercase `webUrl` key, or `data`/`metadata` half-specified | Use `webURL`; supply both selector parts |
| No link though field has URLs | Displayed column itself Web URL data-category | Remove rule; data-category auto-link applies |
| Link → visible val, not URL field | Column source not wrapped in `Aggregation` | Wrap column exprs in `Aggregation` (`Function: 3`); measures directly |
| Non-URL / malformed vals no links | Runtime URL validation rejects them | Source field must yield absolute `http(s)` URLs |
