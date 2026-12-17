# Azure Map Visual Authoring Guide

## Contents

- [Overview](#overview)
  - [When a Map Fails to Render](#when-a-map-fails-to-render)
- [Template](#template)
- [Roles](#roles)
- [Layers](#layers)
  - [Markers — icon, size, and clustering (`bubbleLayer`)](#markers--icon-size-and-clustering-bubblelayer)
  - [Heat map (`heatMapLayer`)](#heat-map-heatmaplayer)
  - [3D column (`barChart`)](#3d-column-barchart)
  - [Path / line (`pathLayer`)](#path--line-pathlayer)
  - [Reference layer — GeoJSON overlay (`referenceLayer`)](#reference-layer--geojson-overlay-referencelayer)
- [Add Data-Driven Formatting](#add-data-driven-formatting)


## Overview

Always `azureMap` for map visuals.

**Do not use `map` / `filledMap`** — legacy Bing Maps; never create. `powerbi-report-author validate` raises `PBIR_VISUAL_TYPE_DEPRECATED` (warning).

### When a Map Fails to Render

Geocode/render failures (unsupported data format, ambiguous location names, missing coords) →

1. **Debug** — field names, data vals, geocoding compatibility
2. **Try alt geo fields/coords** — lat/lon columns, more specific location column, or different level (e.g. country vs city)
3. **Ask user** — unresolvable → `ask_user`: describe problem, ask which field or whether lat/lon columns exist
4. **Do not silently substitute non-map visual** for data/geocoding issues — user explicitly requested map + geography workable → `ask_user` before changing visual type. Non-map substitute for resolvable data problem violates design brief.
5. **Azure Maps unavailable in env** (e.g. tenant policy, unsupported region) → fall back to non-map encoding (e.g. `tableEx` of locations w/ CF, or `clusteredBarChart` by region) + tell user why map replaced. Avoid legacy `map` / `filledMap` as fallbacks; `shapeMap` = specialized visual for built-in/custom shape geographies, not general Azure Maps substitute.

---

## Template

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 20, "y": 20, "z": 0, "height": 400, "width": 610, "tabOrder": 0 },
  "visual": {
    "visualType": "azureMap",
    "query": {
      "queryState": {
        "Category": {
          "projections": [
            {
              "field": {
                "Column": {
                  "Expression": { "SourceRef": { "Entity": "<TableName>" } },
                  "Property": "<LocationColumnName>"
                }
              },
              "queryRef": "<TableName>.<LocationColumnName>",
              "nativeQueryRef": "<LocationColumnName>",
              "active": true
            }
          ]
        },
        "Size": {
          "projections": [
            {
              "field": {
                "Measure": {
                  "Expression": { "SourceRef": { "Entity": "<TableName>" } },
                  "Property": "<MeasureName>"
                }
              },
              "queryRef": "<TableName>.<MeasureName>",
              "nativeQueryRef": "<MeasureName>",
              "active": true
            }
          ]
        }
      }
    },
    "objects": {}
  }
}
```

## Roles

| Role | Display Name | Kind | Required | Max |
|------|-------------|------|----------|-----|
| Category | Location | Grouping | ✅ | — |
| Size | Size | Measure | — | 1 |
| Series | Legend | Grouping | — | 1 |
| Y | Latitude | GroupingOrMeasure | — | 1 |
| X | Longitude | GroupingOrMeasure | — | 1 |
| Tooltips | Tooltips | Measure | — | — |
| PathID | Path ID | Grouping | — | 1 |
| PointOrder | Point Order | Grouping | — | 1 |

> **Tip**: bind geo column (country, state, city) to `Category` → auto geocoding; lat/lon only if you have coord data.

`PathID` + `PointOrder` only for [path layer](#path--line-pathlayer).

## Layers

`azureMap` stacks layers over same `Category` locations; each layer = formatting object w/ enable toggle. **Bubble/marker layer on by default**; enable others explicitly + set `bubbleLayer.show` `false` when only that layer should show. **Exception: path layer** — keep marker layer on (renders points), enable `pathLayer` to connect them (see below). Discover exact props + enums before authoring:

```bash
# object = bubbleLayer | heatMapLayer | barChart | pathLayer | referenceLayer
powerbi-report-author formatting describe-object azureMap <object>
powerbi-report-author formatting describe-property azureMap <object> <property>
```

Encode every val: `powerbi-report-author expr encode --kind <bool|integer|number|string|color> <value>`.

| Layer | Object | Enable toggle | Extra roles |
|-------|--------|---------------|-------------|
| Markers | `bubbleLayer` | `show` | `Size` (optional, `sizeByValue`) |
| Heat map | `heatMapLayer` | `show` | `Size` (optional, `heatMapUseSize`) |
| 3D column | `barChart` | `showModern` | `Size` (optional, `heightByValue`) |
| Path (line) | `pathLayer` | `show` (keep `bubbleLayer` on) | `PathID` (required) + `PointOrder` |
| Reference (GeoJSON) | `referenceLayer` | `show` | none (external file) |

> 3D columns: enable w/ **`barChart.showModern`** (modern renderer), not legacy `barChart.show`; height via **`heightPixels`/`heightMeters`** (+ `heightUnit`), never legacy `barHeight`.

**Layer compatibility.** One primary data layer per visual. Marker, heat map, 3D column, filled map layers can combine, but stacking = clutter → prefer single data layer per visual (or split across visuals). Combining constraint: **filled map layer req `Size` field well empty** — binding `Size` disables it. **Path layer exclusive w/ other data layers**: enabling it (binding `PathID`) auto turns off heat map, 3D column, filled map + disables bubble clustering. Path layer works only w/ marker layer (renders its points) + static `referenceLayer` overlay. `referenceLayer` + `tileLayer` = independent context overlays, usable on any data layer (only data-bound reference-layer coloring unavailable while path layer on).

Examples below: each layer's appearance + magnitude, fixed and `Size`-driven.

### Markers — icon, size, and clustering (`bubbleLayer`)

Default = circle icons. Sizing:

- **Fixed radius** — `Size` well empty, `sizeByValue` `false`, literal `bubbleRadius`.
- **`Size`-driven** — bind `Size` well (see Template), `sizeByValue` `true`.

**Fixed radius:**

```json
"bubbleLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "sizeByValue": { "expr": { "Literal": { "Value": "false" } } },
    "bubbleRadius": { "expr": { "Literal": { "Value": "10D" } } }
  } }
]
```

**`Size`-driven:**

```json
"bubbleLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "sizeByValue": { "expr": { "Literal": { "Value": "true" } } }
  } }
]
```

Clustering (nearby points → aggregated bubbles labelled w/ count): `clusteringEnabled` `true`. Req marker layer on, default `Circle` icon, no `PathID` bound (custom icons/images + path layer disable it).

```json
"bubbleLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "clusteringEnabled": { "expr": { "Literal": { "Value": "true" } } }
  } }
]
```

Image markers: `markerType` = `image`, `imageSourceType` = `imageUrl`, valid http/https URL in `imageUrl`. Loaded cross-origin → URL must serve CORS (`Access-Control-Allow-Origin`); non-CORS → broken-image placeholder. Static-authored image markers unreliable in Desktop (placeholder/render error) → set interactively in Desktop; default to `icon` markers for authored reports. Do not apply fill-color CF to image markers (Desktop disables marker Fill group for `markerType: "image"`). Data-driven formatting on image marker → Field-only `bubbleLayer.markerRotation`.

### Heat map (`heatMapLayer`)

```json
"heatMapLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "heatMapRadius": { "expr": { "Literal": { "Value": "25D" } } },
    "heatMapRadiusUnit": { "expr": { "Literal": { "Value": "'pixels'" } } },
    "heatMapIntensity": { "expr": { "Literal": { "Value": "0.5D" } } },
    "heatMapUseSize": { "expr": { "Literal": { "Value": "true" } } }
  } }
],
"bubbleLayer": [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ]
```

`heatMapUseSize: true` → intensity weighted by `Size` measure. **Fixed intensity**: `Size` well empty, `heatMapUseSize: false`, literal `heatMapIntensity`. Color stops (`heatMapColorLow` / `heatMapColorCenter` / `heatMapColorHigh`) = static `fill`s.

### 3D column (`barChart`)

```json
"barChart": [
  { "properties": {
    "showModern": { "expr": { "Literal": { "Value": "true" } } },
    "heightUnit": { "expr": { "Literal": { "Value": "'pixels'" } } },
    "heightPixels": { "expr": { "Literal": { "Value": "80L" } } },
    "widthUnit": { "expr": { "Literal": { "Value": "'pixels'" } } },
    "widthPixels": { "expr": { "Literal": { "Value": "12L" } } },
    "heightByValue": { "expr": { "Literal": { "Value": "true" } } },
    "defaultColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1F77B4'" } } } } }
  } }
],
"bubbleLayer": [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ]
```

`heightByValue: true` → height scaled by `Size` measure. **Fixed height**: `Size` well empty, `heightByValue: false`, literal `heightPixels` (or `heightMeters`). `barShape` = `'0'` (box) or `'1'` (cylinder).

### Path / line (`pathLayer`)

Ordered lines through locations. Works **w/ marker layer**: `bubbleLayer` (on by default) renders points, `pathLayer` draws connecting lines → enable `pathLayer`, leave `bubbleLayer.show` on. **Req `PathID` grouping** (1 line per val), normally + `PointOrder` grouping to sequence points. Point locations via **required `Category`** role: only `X`/`Y` w/o `Category` → `PBIR_ROLE_REQUIRED_MISSING`; `Category` + `X`/`Y` together → visual error → bind `Category` (not `X`/`Y`). Add roles to `queryState`:

```json
"Category": { "projections": [ { "field": { "Column": { "Expression": { "SourceRef": { "Entity": "Routes" } }, "Property": "StopName" } }, "queryRef": "Routes.StopName", "nativeQueryRef": "StopName", "active": true } ] },
"PathID": { "projections": [ { "field": { "Column": { "Expression": { "SourceRef": { "Entity": "Routes" } }, "Property": "RouteId" } }, "queryRef": "Routes.RouteId", "nativeQueryRef": "RouteId", "active": true } ] },
"PointOrder": { "projections": [ { "field": { "Column": { "Expression": { "SourceRef": { "Entity": "Routes" } }, "Property": "Stop" } }, "queryRef": "Routes.Stop", "nativeQueryRef": "Stop" } ] }
```

```json
"pathLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#D13438'" } } } } },
    "strokeWidth": { "expr": { "Literal": { "Value": "3L" } } }
  } }
]
```

### Reference layer — GeoJSON overlay (`referenceLayer`)

External boundary file overlay (GeoJSON, KML, WKT, zipped shapefile), independent of data roles. `datasourceType` = `url`, file URL in `referenceLayerUrl`; style polygons/lines/bubbles w/ matching `*Color` / `*Width` props.

```json
"referenceLayer": [
  { "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "datasourceType": { "expr": { "Literal": { "Value": "'url'" } } },
    "referenceLayerUrl": { "expr": { "Literal": { "Value": "'https://raw.githubusercontent.com/Azure-Samples/AzureMapsCodeSamples/main/Static/data/geojson/US_States_500k.json'" } } },
    "polygonFillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#88CCEE'" } } } } },
    "polygonStrokeColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#33445A'" } } } } }
  } }
]
```

## Add Data-Driven Formatting

After roles, target layer, magnitude, static look → Conditional formatting — Azure Maps layers (see `conditional-formatting-part-02.md`, section `azure-maps-layers`) for data-driven icon-marker fill, marker rotation, 3D-column fill, choropleth fill.
