# Page-Level Formatting (`page.json` objects)

Canvas, wallpaper, page-level bg images. All in `page.json → objects`, PBIR expression encoding.

> **Read first:** `formatting-overview.md` (see `formatting-overview.md`) — cascade + encoding. Visual-level (`visual.json`) → `formatting.md` (see `formatting.md`). Filter pane / card chrome (also `page.json`, separate concern) → `filter-pane.md` (see `filter-pane.md`).

## Contents

- [Canvas Background (`background`)](#canvas-background-background)
- [Wallpaper (`outspace`)](#wallpaper-outspace)
- [Dynamic Color Limitation](#dynamic-color-limitation)
- [Background Images](#background-images)

## Canvas Background (`background`)

Canvas rectangle behind all visuals. **Page-level** object ≠ VCO `background` on visuals.

> **⚠️ Page background has NO `show` prop** — always visible. Only VCO `background` supports `show`. Do not add `"show": true/false` to page background → schema rejects.

```json
"background": [{
  "properties": {
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#F5F5F5'" } } } } },
    "transparency": { "expr": { "Literal": { "Value": "0D" } } }
  }
}]
```

Properties: `color` (fill), `image` (see below), `transparency` (0–100).

## Wallpaper (`outspace`)

Area behind/outside canvas:

```json
"outspace": [{
  "properties": {
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0D1117'" } } } } },
    "transparency": { "expr": { "Literal": { "Value": "0D" } } }
  }
}]
```

Same props as `background`: `color`, `image`, `transparency`.

**⚠️ Transparency pitfall**: canvas bg at high transparency (e.g. white at 80%) = translucent overlay → wallpaper bleeds through, unexpected composite colors. Dark themes → both layers opaque dark.

## Dynamic Color Limitation

Canvas bg + wallpaper colors do **not** support field-value CF. Desktop doesn't evaluate `Measure`, `Column`, `FillRule`, `Conditional` exprs at:

- `page.json → objects.background[].properties.color`
- `page.json → objects.outspace[].properties.color`

Schema leaves these structurally open → data-bound expr passes validation but silently renders default color. Use static color expr (e.g. `Literal`). User asks measure-driven page color → explain page-level target unsupported; do not write data-bound expr that looks valid but doesn't render.

## Background Images

`background` + `outspace` both support images. `image` prop uses **nested `image` sub-object** — same as visual plot area bg images (see `image.md` § Plot Area Background Image (see `image.md`, section `plot-area-background-image-plotareaimage`)).

**⚠️ Nested `image.image` req** (`image.image.name`, `image.image.url`, `image.image.scaling`). Flat `image.name/url/scaling` silently fails to render.

**⚠️ Image must be copied to `StaticResources/RegisteredResources/` + registered in `report.json` — workflow in `image.md` (see `image.md`).**

```json
"background": [{
  "properties": {
    "image": {
      "image": {
        "name": { "expr": { "Literal": { "Value": "'my-bg-image.png'" } } },
        "url": {
          "expr": {
            "ResourcePackageItem": {
              "PackageName": "RegisteredResources",
              "PackageType": 1,
              "ItemName": "my-bg-image17123456789012345.png"
            }
          }
        },
        "scaling": { "expr": { "Literal": { "Value": "'Fit'" } } }
      }
    },
    "transparency": { "expr": { "Literal": { "Value": "0D" } } },
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } }
  }
}]
```

**Image fit modes:**

| Value | Behavior |
|-------|----------|
| `'Fit'` | Fit in bounds, keep aspect (may letterbox) |
| `'Stretch'` | Fill bounds exactly (may distort) |
| `'Fill'` | Fill bounds, keep aspect (may crop) |

## See Also

- `filter-pane.md` (see `filter-pane.md`) — filter pane (`outspacePane`) + filter card (`filterCard`) appearance, also in `page.json → objects`.
