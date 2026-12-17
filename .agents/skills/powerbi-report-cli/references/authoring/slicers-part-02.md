# Slicer Authoring Guide - Part 2

## Contents

  - [Calendar Date Picker Templates](#calendar-date-picker-templates)
  - [Date Between Slicer Template](#date-between-slicer-template)
- [Add/Modify a Slicer](#addmodify-a-slicer)
  - [Slicer types](#slicer-types)
  - [Setting slicer selections](#setting-slicer-selections)
- [Slicer Sync Groups](#slicer-sync-groups)
- [Theme Approach](#theme-approach)
- [Discovering Properties](#discovering-properties)


Continuation of `slicers.md`. Open directly from skill reference index.

### Calendar Date Picker Templates

Bind exactly one renderable Date/DateTime column to `Values`.

`RelativeDatePicker` = calendar-style Date Picker; two selection methods:

- **Manual** — explicit start + end date on calendar. Author unselected state or fixed preselected range.
- **Relative** — rolling range, e.g. Last 30 Days, Last 13 Years.

Keep `data.mode` = `RelativeDatePicker` for both; stored props + filter expression determine active method + value.
Do not substitute `Between` or `Relative` → different compact styles w/o two-tab Date Picker UI.

#### Resolve the date field and preselection

Delegate model discovery to semantic-model authoring skill or modeling MCP server → return renderable Date/DateTime column + exact table/column identity for report query. Fixed Manual preselection → also request live min + max nonblank dates; Relative → pass requested business period so model workflow confirms it intersects data.

Use verified field identity + dates from that capability in templates below; model inspection + DAX-query procedures stay owned by semantic-model capability. No model capability → author unselected Manual state or ask user for date field + intended range.

Start from base slicer template; set:

```json
"data": [{
  "properties": {
    "mode": { "expr": { "Literal": { "Value": "'RelativeDatePicker'" } } }
  }
}]
```

#### Manual

Manual, no preselection → omit `general.filter`, `data.startDate`, `data.endDate`.

Manual, fixed inclusive range → add `startDate` + `endDate` literals to `data` entry + matching `general.filter`. Exclusive filter upper bound = day after `endDate`:

```json
"data": [{
  "properties": {
    "mode": { "expr": { "Literal": { "Value": "'RelativeDatePicker'" } } },
    "startDate": { "expr": { "Literal": { "Value": "datetime'2014-01-01T00:00:00'" } } },
    "endDate": { "expr": { "Literal": { "Value": "datetime'2014-06-30T00:00:00'" } } }
  }
}],
"general": [{
  "properties": {
    "filter": {
      "filter": {
        "Version": 2,
        "From": [{ "Name": "d", "Entity": "<table>", "Type": 0 }],
        "Where": [{
          "Condition": {
            "And": {
              "Left": {
                "Comparison": {
                  "ComparisonKind": 2,
                  "Left": {
                    "Column": {
                      "Expression": { "SourceRef": { "Source": "d" } },
                      "Property": "<date_column>"
                    }
                  },
                  "Right": { "Literal": { "Value": "datetime'2014-01-01T00:00:00'" } }
                }
              },
              "Right": {
                "Comparison": {
                  "ComparisonKind": 3,
                  "Left": {
                    "Column": {
                      "Expression": { "SourceRef": { "Source": "d" } },
                      "Property": "<date_column>"
                    }
                  },
                  "Right": { "Literal": { "Value": "datetime'2014-07-01T00:00:00'" } }
                }
              }
            }
          }
        }]
      }
    }
  }
}]
```

#### Relative

Relative w/ preselection → keep `mode: 'RelativeDatePicker'`, add relative controls to `data`, `dateRange.includeToday`, matching relative `general.filter`. Keep `relativeDuration` ↔ negative `DateAdd` amount in sync. Negative `DateAdd.TimeUnit` = selected period; both enclosing `DateSpan.TimeUnit` stay `0`:

```json
"data": [{
  "properties": {
    "mode": { "expr": { "Literal": { "Value": "'RelativeDatePicker'" } } },
    "relativeRange": { "expr": { "Literal": { "Value": "'Last'" } } },
    "relativePeriod": { "expr": { "Literal": { "Value": "'Days'" } } },
    "relativeDuration": { "expr": { "Literal": { "Value": "30D" } } }
  }
}],
"dateRange": [{
  "properties": {
    "includeToday": { "expr": { "Literal": { "Value": "true" } } }
  }
}],
"general": [{
  "properties": {
    "filter": {
      "filter": {
        "Version": 2,
        "From": [{ "Name": "d", "Entity": "<table>", "Type": 0 }],
        "Where": [{
          "Condition": {
            "Between": {
              "Expression": {
                "Column": {
                  "Expression": { "SourceRef": { "Source": "d" } },
                  "Property": "<date_column>"
                }
              },
              "LowerBound": {
                "DateSpan": {
                  "Expression": {
                    "DateAdd": {
                      "Expression": {
                        "DateAdd": {
                          "Expression": { "Now": {} },
                          "Amount": 1,
                          "TimeUnit": 0
                        }
                      },
                      "Amount": -30,
                      "TimeUnit": 0
                    }
                  },
                  "TimeUnit": 0
                }
              },
              "UpperBound": {
                "DateSpan": {
                  "Expression": { "Now": {} },
                  "TimeUnit": 0
                }
              }
            }
          }
        }]
      }
    }
  }
}]
```

Negative `DateAdd` `TimeUnit`: `0` days, `1` weeks, `2` months, `3` years. `relativePeriod` = matching `Days`, `Weeks`, `Months`, `Years`. Do not apply period unit to `DateSpan.TimeUnit`; Desktop stores both `DateSpan` wrappers = `0`.
Other periods/directions → relative-filter variants in filters.md § Relative Date/Time filter (see `filters.md`, section `relative-datetime-filter`).

Size `RelativeDatePicker` at `w >= 280, h >= 240`.

---

### Date Between Slicer Template

`slicer` in `Between` mode only when users need arbitrary date-range exploration + bound field = renderable Date/DateTime column. Executive dashboards / annual-quarterly grain → prefer compact Year/Period dropdown or tile.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<unique-id>",
  "position": { "x": 1040, "y": 8, "z": 1000, "height": 104, "width": 216, "tabOrder": 1000 },
  "visual": {
    "visualType": "slicer",
    "query": {
      "queryState": {
        "Values": {
          "projections": [{
            "field": { "Column": { "Expression": { "SourceRef": { "Entity": "<table>" } }, "Property": "<date_column>" } },
            "queryRef": "<table>.<date_column>",
            "nativeQueryRef": "<date_column>"
          }]
        }
      }
    },
    "objects": {
      "data": [{ "properties": { "mode": { "expr": { "Literal": { "Value": "'Between'" } } } } }],
      "header": [{ "properties": {
        "show": { "expr": { "Literal": { "Value": "true" } } },
        "text": { "expr": { "Literal": { "Value": "'Date Range'" } } }
      }}]
    },
    "visualContainerObjects": {
      "padding": [{ "properties": {
        "top":    { "expr": { "Literal": { "Value": "8D" } } },
        "bottom": { "expr": { "Literal": { "Value": "8D" } } },
        "left":   { "expr": { "Literal": { "Value": "8D" } } },
        "right":  { "expr": { "Literal": { "Value": "8D" } } }
      }}]
    }
  }
}
```

**Sizing**:
- Compact: **`w=216, h = 84 + top + bottom`** — dates stack. Theme default `8/8` → snap `100` up to 8px grid → **`h=104`**.
- Wider layouts may render side-by-side. No fixed threshold; validate target Desktop build by screenshot; **`h = 60 + top + bottom`** only after both inputs visibly share one row.

Fill + light variants = same as dropdown slicer (see above).

---

## Add/Modify a Slicer

### Slicer types

| Type | `visualType` | Query roles | `data.mode` | Notes |
|------|-------------|-------------|-------------|-------|
| **Dropdown** | `slicer` | `Values` only (Column/Hierarchy) | `'Dropdown'` | Any cardinality, compact; default for executive Year/Period filters |
| **Date Picker** | `slicer` | `Values` only (Date/DateTime column) | `'RelativeDatePicker'` | Calendar-style; Manual + Relative selection |
| **Compact date range** | `slicer` | `Values` only (Date/DateTime column) | `'Between'` | Side-by-side or stacked bounds, no calendar picker |
| **Single** | `slicer` | `Values` only (Column) | `'Single'` | Single-select |
| **Before** | `slicer` | `Values` only (Date/Numeric) | `'Before'` | Upper bound only (≤) |
| **After** | `slicer` | `Values` only (Date/Numeric) | `'After'` | Lower bound only (≥) |
| **Relative date control** | `slicer` | `Values` only (Date column) | `'Relative'` | Compact "Last N days/months/years"; calendar-style req → `RelativeDatePicker` |
| **Relative time** | `slicer` | `Values` only (DateTime column) | `'RelativeTime'` | "Last N minutes/hours" — `data.relativeTimePeriod` instead of `relativePeriod` |
| **Scrollable list** | `listSlicer` | `Values` (Column/Hierarchy), `Tooltips` (Measure/Aggregation) | — | Default list-style. No `data.mode`. |
| **Button/tile** | `advancedSlicerVisual` | `Values` (1 Column only), `Label` (1 Measure, optional), `Tooltips` (Aggregations) | — | ≤10 values, tile layout. No `data.mode`. |

**Temporal decision matrix:**

| Signal | Use |
|---|---|
| Executive page, annual grain, ≤10 years | Year dropdown or year tile |
| Discrete period comparison (e.g., 2020 vs 2023) | Year/month dropdown with multi-select |
| Month/quarter reporting with 12-36 periods | Period dropdown or relative date |
| Calendar-based day/month range exploration on Date/DateTime field | `RelativeDatePicker` |
| Compact lower/upper date bounds | `Between` |
| Integer/text date key or date picker does not render | Year/Period dropdown |

**Constraints:**
- `data.mode` only on classic `slicer` — not `listSlicer` / `advancedSlicerVisual`.
- `advancedSlicerVisual` → only **one field** in `Values`.
- Hierarchies: only `slicer` (mode: Basic/Dropdown) + `listSlicer`. Expanded nodes → `expansionStates` (see expressions.md).
- Full-date column ≠ automatic Date Picker (see temporal matrix above).

### Setting slicer selections

`general.filter` in `objects` = selected values. Only for preselecting specific values — omit entirely for default "All" state.

```json
"general": [{
  "properties": {
    "orientation": { "expr": { "Literal": { "Value": "0D" } } },
    "filter": {
      "filter": {
        "Version": 2,
        "From": [
          { "Name": "d", "Entity": "dim_company", "Type": 0 }
        ],
        "Where": [{
          "Condition": { /* filter expression — see expressions.md */ },
          "Annotations": {
            "filterExpressionMetadata": {
              "expressions": [{ /* Column Expression for the filtered field */ }],
              "decomposedIdentities": {
                "values": [[
                  { "0": [{ "Literal": { "Value": "'A. Datum'" } }] },
                  { "1": [{ "Literal": { "Value": "'N'" } }] },
                  { "2": [{ "Literal": { "Value": "5L" } }] },
                  { "3": [{ "Literal": { "Value": "'A. Datum'" } }] }
                ]],
                "columns": [{ "value": { /* Column Expression — grouping key */ } }]
              },
              "valueMap": [{ "0": "A. Datum", "1": "N", "2": "5", "3": "A. Datum" }]
            }
          }
        }]
      }
    }
  }
}]
```

- `decomposedIdentities.values` — selected values as literals
- `decomposedIdentities.columns` — grouping key columns
- `valueMap` — `decomposedIdentities` indices → queryRef values
- `expansionStates` — hierarchy slicers w/ expanded nodes only; `identityKeys` first level only, `identityValues` inside `root.children[]` only when specific node toggled open
- **Literal format**: strings = single quotes inside double (`"Value": "'A. Datum'"`); numbers = type suffix (`"Value": "5L"`).

---

## Slicer Sync Groups

Sync across pages → selection change on one page applies to all slicers in same sync group. Add `syncGroup` inside `visual` (sibling of `visualType`, `query`, `objects`):

```json
{
  "visual": {
    "visualType": "slicer",
    "syncGroup": {
      "groupName": "DateSync",
      "fieldChanges": true,
      "filterChanges": true
    },
    "query": { /* ... */ },
    "objects": { /* ... */ }
  }
}
```

| Property | Type | Description |
|----------|------|-------------|
| `groupName` | string | Unique sync group name; same `groupName` across pages → synced. |
| `fieldChanges` | boolean | `true` → field/projection changes propagate to group. |
| `filterChanges` | boolean | `true` → filter/selection changes propagate to group. |

**Rules:**
- Same sync group → same `visualType` + bound column. Same type + same filter expressions OK in one group — e.g. two `slicer` visuals bound to `Date.Date`, mode `'Between'`.
- Same `groupName` on each synced slicer (e.g. `"DateSync"`; any unique string).
- Typically both `fieldChanges: true` + `filterChanges: true`.

> **Note:** published PBIR schemas (`visualContainer/2.5.0–2.9.0`) don't list `syncGroup`; internal schema (`visualConfiguration/9999.0.0`) has full type definition. Desktop reads/writes it correctly.

---

## Theme Approach

Report-wide slicer defaults via theme `visualStyles` (plain JSON, not PBIR `expr` wrappers):

```json
"slicer": {
  "*": {
    "header": [{
      "fontFamily": "Segoe UI Semibold",
      "textSize": 10,
      "fontColor": { "solid": { "color": "#252423" } },
      "outlineStyle": 0
    }],
    "items": [{
      "fontFamily": "Segoe UI Variable, Segoe UI, sans-serif",
      "textSize": 9,
      "fontColor": { "solid": { "color": "#252423" } },
      "outlineStyle": 0,
      "padding": 2
    }]
  }
}
```

Global `*.*` wildcard also gives: border (#E8E8E8, radius=8), hidden visual header, VCO padding (8px). Per VCO override caveat, `*.*.padding` **dropped** once slicer sets any per-visual VCO → every slicer template redeclares `padding` explicitly: `8/8/8/8` normal, `0/0/0/0` fill variant (white fill reaches edges).

> `header.text` does **NOT** usefully cascade from theme (same name on every slicer) → always set per-visual.

---

## Discovering Properties

```bash
# List all formatting objects for a slicer type
powerbi-report-author formatting list-objects slicer
powerbi-report-author formatting list-objects advancedSlicerVisual
powerbi-report-author formatting list-objects listSlicer

# Inspect specific objects
powerbi-report-author formatting describe-object slicer header
powerbi-report-author formatting describe-object slicer items
powerbi-report-author formatting describe-object slicer data
powerbi-report-author formatting describe-object slicer selection

# Search across all objects
powerbi-report-author formatting search slicer "font|text|padding"
```
