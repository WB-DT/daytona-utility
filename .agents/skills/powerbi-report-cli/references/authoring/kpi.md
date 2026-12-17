# KPI Visual

> **Schema version:** `2.10.0` for new visuals; keep existing version when editing.

## Roles

| Role | Required | Kind | Max |
|------|----------|------|-----|
| `Indicator` | ✓ | Measure or Aggregation | 1 |
| `TrendLine` | — | Column (date/numeric) | 1 |
| `Goal` | — | Measure or Aggregation | 2 |

Formatting objects: `general`, `goals`, `indicator`, `lastDate`, `status`, `trendline`

## Why KPI Goes Blank

Fails silently (no error, blank render) when:

- **`Indicator` bound to column**: req `kind: Measure` or `kind: Aggregation`; raw column expr → `PBIR_ROLE_KIND_MISMATCH`. Use DAX measure or wrap column in aggregation.
- **`Indicator` = `BLANK` at latest trend point**: date table extends into future → latest row blank. Fix: `CALCULATE([Metric], LASTNONBLANK('Date'[Date], [Metric]))` or `COALESCE([Metric], 0)`.
- **`TrendLine` bound to text/category column**: must be date, datetime, or monotonically increasing numeric; text → blank sparkline.
- **`Goal` grain ≠ `Indicator`**: Goal measure at coarser grain than Indicator time axis → target blank or zero. Fix: `CALCULATE([Annual Target], ALL('Date'[Month]))`.
- **`Goal` bound to raw numeric column**: only `Measure` / `Aggregation` accepted; raw column expr → `PBIR_ROLE_KIND_MISMATCH`.

## Complete Example

Minimal query skeleton, all 3 roles (empty `objects` / `visualContainerObjects` — add formatting entries from list above as needed):

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "c3d4e5f6a7b8c9d0e1f2",
  "position": { "x": 20, "y": 20, "z": 1000, "height": 200, "width": 320, "tabOrder": 1000 },
  "visual": {
    "visualType": "kpi",
    "query": {
      "queryState": {
        "Indicator": {
          "projections": [{
            /* Aggregation/Measure Expression */
          }]
        },
        "TrendLine": {
          "projections": [{
            /* date/numeric Column Expression */
          }]
        },
        "Goal": {
          "projections": [{
            /* Measure or Aggregation Expression */
          }]
        }
      }
    },
    "objects": {},
    "visualContainerObjects": {}
  }
}
```
