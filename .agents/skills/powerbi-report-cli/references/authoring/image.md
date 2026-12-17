# Image Visual Authoring Guide

Create/configure PBIR image visuals: 3 source types + links to formatting ref.

## Table of Contents
- [Source Types Overview](#source-types-overview)
- [1. Local File Image](#1-local-file-path-to-the-image)
- [2. URL Image](#2-a-url-from-the-web)
- [3. Data-Bound Image](#3-select-from-data)
- [Image Formatting (`objects.image`)](#image-formatting-objectsimage)
- [Plot Area Background Image (`plotArea.image`)](#plot-area-background-image-plotareaimage)

---

## Source Types Overview

Report may be new or existing (pages/visuals present, images maybe already in resources folder + registered). Never assume source type or image source.

Sources:
1. Local file path
2. URL (web)
3. Select from data

Source unspecified / user just asks to add image → prompt w/ source options. Do NOT render even empty image visual layout; prompt for source first, unless user specifically asks for layout only.

Each source → different structure + props.

> **Images in table/matrix cells** (image-URL field per row, not standalone visual) = different feature → conditional-formatting.md § Type 7: Image Field Values (see `conditional-formatting-part-07.md`, section `type-7-image-field-values`).

### 1. Local file path to the image

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 16, "y": 16, "z": 0, "height": 104, "width": 304, "tabOrder": 0 },
  "visual": {
    "visualType": "image",
    "objects": {
      "general": [{
        "properties": {
          "imageUrl": {
            "expr": {
              "ResourcePackageItem": {
                "PackageName": "RegisteredResources",
                "PackageType": 1,
                "ItemName": "<filename_in_RegisteredResources>.<ext>"
              }
            }
          }
        }
      }]
    },
    "drillFilterOtherVisuals": true
  }
}
```
**⚠️ Important**: use `ResourcePackageItem` expr (NOT URL literal). File must exist in `StaticResources/RegisteredResources/` + be registered in `report.json` → `resourcePackages[]`. Image already exists → reuse, no duplicate copy.

**Filename convention**: copying to `RegisteredResources/` → append unique numeric suffix (e.g. timestamp) to base name before extension (mimics Desktop, avoids collisions). Original filename kept as display name in `image.image.name` (bg images); `ResourcePackageItem.ItemName` refs use suffixed name.

| Concept | Example |
|---------|---------|
| Original file | `screenshot2.png` |
| File on disk in RegisteredResources | `screenshot217123456789012345.png` |
| `report.json` resource `name` & `path` | `screenshot217123456789012345.png` |
| `ResourcePackageItem.ItemName` | `screenshot217123456789012345.png` |
| `image.image.name` (display name) | `'screenshot2.png'` |

**Registration in `report.json`** — add `RegisteredResources` entry (or append to existing):

```json
"resourcePackages": [
  {
    "name": "RegisteredResources",
    "type": "RegisteredResources",
    "items": [
      {
        "name": "my_image17123456789012345.png",
        "path": "my_image17123456789012345.png",
        "type": "Image"
      }
    ]
  }
]
```

- **`type` must be `"Image"`** — not `"ResourceItem"` or other (fails schema validation).
- **All filenames must include extension** (e.g. `.png`, `.jpg`, `.svg`); omitting → changes file type, breaks rendering.
- **`name`** = id used by visual's `ResourcePackageItem.ItemName` → must match exactly.
- **`path`** = filename on disk in `StaticResources/RegisteredResources/`.

### 2. A url (from the web)

**⚠️ URL image reqs**:
- **Publicly accessible** (anonymous, no sign-in). Test in incognito browser.
- Points **directly to image file** (e.g. `.jpg`, `.png`, `.gif`, `.bmp`, `.svg`), not webpage containing it.
- **HTTPS** — HTTP may work in Desktop but can be blocked by Power BI Service.
- Reference: https://community.fabric.microsoft.com/t5/Desktop/Image-URL-creation/td-p/1910627

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 16, "y": 16, "z": 0, "height": 104, "width": 304, "tabOrder": 0 },
  "visual": {
    "visualType": "image",
    "objects": {
      "image": [
        {
          "properties": {
            "sourceType": {
              "expr": {
                "Literal": {
                  "Value": "'imageUrl'"
                }
              }
            },
            "sourceUrl": {
              "expr": {
                "Literal": {
                  "Value": "'<url_to_the_image_location>'"
                }
              }
            }
          }
        }
      ]
    },
    "drillFilterOtherVisuals": true
  }
}
```

### 3. Select from data
Data-bound image URLs: column/measure must have **Data Category = "Image URL"** in semantic model.

> ⚠️ **Validate field before creating ANY data-bound image visual:**
> 1. Inspect TMDL files; search for `dataCategory: ImageUrl` (shows which fields can render as images). Check the **specific field user requested**.
> 2. Field lacks `dataCategory: ImageUrl` → warn user before proceeding (visual renders blank/error; user may not know req). Present alternatives, confirm user's choice before creating.
> 3. Proceed only when field has `dataCategory: ImageUrl`, or after user chose alternative.

- **Requested field lacks ImageUrl** (e.g. `Revenue`) → **warn user before creating.** Alternatives: (1) field w/ `dataCategory: ImageUrl` (list any found), (2) local file or URL image, (3) add `dataCategory: ImageUrl` to model column/measure containing image URLs. Confirm user's choice before creating.
- **No ImageUrl fields at all** → tell user model has no ImageUrl fields. Suggest local file / URL; confirm before creating any data-bound image visual.
- **One ImageUrl field** → safe to use.
- **Multiple ImageUrl fields** → prompt user to pick. Do NOT pick randomly unless user asks.

**From a measure:**

```json
"sourceField": {
  "expr": {
    "Measure": {
      "Expression": {
        "SourceRef": {
          "Entity": "<TableName>"
        }
      },
      "Property": "<MeasureName>"
    }
  }
}
```

**From a column** (wrapped in Aggregation with `Function: 3` = Min):

```json
"sourceField": {
  "expr": {
    "Aggregation": {
      "Expression": {
        "Column": {
          "Expression": {
            "SourceRef": {
              "Entity": "<TableName>"
            }
          },
          "Property": "<ColumnName>"
        }
      },
      "Function": 3
    }
  }
}
```

Full visual template (measure):

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 16, "y": 16, "z": 0, "height": 280, "width": 280, "tabOrder": 0 },
  "visual": {
    "visualType": "image",
    "objects": {
      "image": [
        {
          "properties": {
            "sourceType": {
              "expr": {
                "Literal": {
                  "Value": "'imageData'"
                }
              }
            },
            "sourceField": {
              "expr": {
                "Measure": {
                  "Expression": {
                    "SourceRef": {
                      "Entity": "<TableName>"
                    }
                  },
                  "Property": "<MeasureName>"
                }
              }
            }
          }
        }
      ]
    },
    "drillFilterOtherVisuals": true
  }
}
```

## Image Formatting (`objects.image`)

`image` object (`objects.image`) props control **image content area** (border, background, corner radius, effects). Discover via CLI:

```bash
powerbi-report-author formatting describe-object image image    # image-level properties
powerbi-report-author formatting search image <property>      # find which object owns a property
```

### Image object vs Visual Container Objects (VCO) — overlapping properties

**Two formatting layers**, both can be active at once:

| Concern | Image object (`objects.image`) | VCO (`visualContainerObjects`) |
|---------|-------------------------------|-------------------------------|
| **Scope** | Image content area | Outer container card (incl. title/subtitle area) |
| **Border** | `strokeShow/strokeColor/strokePattern/strokeWidth/strokeTransparency` — `solid`, `dashed`, `dotted` | `border.show/color/width/radius` — solid only |
| **Background** | `backgroundEnabled/backgroundColor` — behind image content | `background.show/color/transparency` — behind whole card |
| **Corner radius** | `cornerRadius` + per-corner variants — rounds image content | `border.radius` — rounds outer card |

**⚠️ Routing rule** — layers overlap (border, background, corner radius) → always run `powerbi-report-author formatting search image <property>` to find correct object before setting val. `image` object = content area; VCO = outer card.

## Plot Area Background Image (`plotArea.image`)

**Not** an image visual — bg image rendered *behind* data area of chart visual (bar, column, line, etc.) that supports `plotArea` object.

> **Routing — "background image" disambiguation:**
> - "background image" for specific chart visual → `visual.objects.plotArea.image` (this section)
> - "page background image" / "canvas background" → `page-formatting.md` § Background Images (see `page-formatting.md`, section `background-images`)
> - User adds image visual itself → [Source Types Overview](#source-types-overview)

Confirm `plotArea` support: `powerbi-report-author formatting search <visualType> "plotArea"`; inspect `image` sub-structure: `powerbi-report-author formatting describe-object <visualType> plotArea`.

### Example — Local registered resource as plot area background

```json
"plotArea": [{
  "properties": {
    "transparency": { "expr": { "Literal": { "Value": "0D" } } },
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
    }
  }
}]
```

**⚠️ Plot areas + page backgrounds both use nested `image.image`** (`image.image.name`, `image.image.url`, `image.image.scaling`). Flat `image.name/url/scaling` silently fails to render.

**⚠️ Registration req:** copy image to `StaticResources/RegisteredResources/` + register in `report.json` — same as local-file source above.