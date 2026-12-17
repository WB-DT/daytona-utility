# Bookmark Authoring

Report bookmarks = deterministic saved state for storytelling, show/hide panels, chart swaps, reset views, button nav. Scope: **report bookmarks stored in PBIR** only; personal bookmarks (user/service state) out of scope.

## Contents

- [Required workflow](#required-workflow)
- [File layout](#file-layout)
- [Bookmark index and groups](#bookmark-index-and-groups)
- [Bookmark state](#bookmark-state)
- [Visibility toggles and chart swaps](#visibility-toggles-and-chart-swaps)
- [Current page](#current-page)
- [Filter and slicer state](#filter-and-slicer-state)
- [Bookmark buttons](#bookmark-buttons)
- [Bookmark navigator](#bookmark-navigator)
- [Validation diagnostics](#validation-diagnostics)
- [Desktop verification checklist](#desktop-verification-checklist)
- [Anti-patterns](#anti-patterns)

## Required workflow

1. Inspect existing page, visual, filter names.
2. Copy `$schema` vals from bookmark files in same report. No bookmarks yet → use template schema versions below; Desktop upgrades on save.
3. Create each `definition/bookmarks/<bookmarkName>.bookmark.json`.
4. Add every bookmark to `definition/bookmarks/bookmarks.json` (direct or group child).
5. Wire button actions to bookmark's exact `name`.
6. Run `powerbi-report-author validate <Report>.Report`.
7. Reload in Desktop; exercise every forward + reverse transition.

State uses raw PBIR IDs, not display names:

- Page refs → `page.json` → `name`.
- Visual refs → `visual.json` → `name`.
- New live filter state → start from matching `filterConfig.filters[]` entry.
- Button targets → bookmark file's `name`.

Do not invent or shorten IDs.

## File layout

```text
definition/
├── bookmarks/
│   ├── bookmarks.json
│   ├── <bookmarkName>.bookmark.json
│   └── <bookmarkName>.bookmark.json
└── pages/
```

File name MUST = its `name` prop:

```text
definition/bookmarks/32e6a5dec73817815177.bookmark.json
```

```json
{
  "name": "32e6a5dec73817815177"
}
```

Mismatch → `PBIR_BOOKMARK_NAME_FILE_MISMATCH`.

## Bookmark index and groups

`bookmarks.json` = ordering + groups.

### Ungrouped bookmark

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/bookmarksMetadata/1.0.0/schema.json",
  "items": [
    {
      "name": "32e6a5dec73817815177"
    }
  ]
}
```

### Bookmark group

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/bookmarksMetadata/1.0.0/schema.json",
  "items": [
    {
      "displayName": "View selector",
      "name": "b95e490160978ca1c3d9",
      "children": [
        "32e6a5dec73817815177",
        "b7082154158c6ccc84be"
      ]
    }
  ]
}
```

Rules:

- Every child MUST name existing `.bookmark.json`.
- Bookmark appears exactly once in index.
- Group `name` = own unique ID; no bookmark file needed.
- `displayName` user-facing; spaces OK.
- Unindexed bookmark file → not in report bookmark list.

## Bookmark state

Three main sections:

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/bookmark/2.1.0/schema.json",
  "displayName": "Show chart",
  "name": "32e6a5dec73817815177",
  "options": {
    "targetVisualNames": [],
    "suppressData": true,
    "suppressDisplay": false,
    "suppressActiveSection": true,
    "applyOnlyToTargetVisuals": false
  },
  "explorationState": {
    "version": "1.3",
    "activeSection": "fb1f349df66655761237",
    "sections": {}
  }
}
```

### Options mapping

PBIR stores inverse of several Desktop checkboxes:

| Desktop bookmark option | PBIR field | Enabled value |
|---|---|---|
| Data | `suppressData` | `false` |
| Display | `suppressDisplay` | `false` |
| Current page | `suppressActiveSection` | `false` |
| Selected visuals | `applyOnlyToTargetVisuals` | `true` |

Combos:

| Pattern | Data | Display | Current page | Selected visuals |
|---|---:|---:|---:|---:|
| Show/hide or chart swap | Off | On | Usually Off | Usually Off |
| Reset filters/slicers | On | Optional | Off | Usually Off |
| Story step across pages | As needed | On | On | Usually Off |

Pure visibility toggle → Data off (`suppressData: true`) so click doesn't reset slicers/filters.

### Target visuals

Deterministic display snapshots: list exact visual IDs, state entries only for those, default `applyOnlyToTargetVisuals` = `false`:

```json
"options": {
  "targetVisualNames": [
    "f0b7a9e5317ef5d3cb16",
    "9f489283587461417621"
  ],
  "suppressData": true,
  "suppressDisplay": false,
  "suppressActiveSection": true,
  "applyOnlyToTargetVisuals": false
}
```

Every targeted visual needs state entry in page's `visualContainers`. Avoid targeting only the visual that becomes visible; include both toggle sides → deterministic reverse.

`applyOnlyToTargetVisuals: true` only when user explicitly requests Desktop **Selected visuals** option. Physically verify: some Desktop builds accept PBIR but ignore authored display/filter state w/ this flag.

## Visibility toggles and chart swaps

Visibility path:

```text
explorationState.sections.<pageName>.visualContainers.<visualName>
```

Visible visual → empty state OK:

```json
"f0b7a9e5317ef5d3cb16": {
  "singleVisual": {}
}
```

Hidden → `display.mode: "hidden"`:

```json
"9f489283587461417621": {
  "singleVisual": {
    "display": {
      "mode": "hidden"
    }
  }
}
```

Full two-bookmark chart/table toggle:

```json
{
  "displayName": "Show chart",
  "name": "32e6a5dec73817815177",
  "options": {
    "targetVisualNames": [
      "f0b7a9e5317ef5d3cb16",
      "9f489283587461417621"
    ],
    "suppressData": true,
    "suppressDisplay": false,
    "suppressActiveSection": true,
    "applyOnlyToTargetVisuals": false
  },
  "explorationState": {
    "version": "1.3",
    "activeSection": "fb1f349df66655761237",
    "sections": {
      "fb1f349df66655761237": {
        "visualContainers": {
          "f0b7a9e5317ef5d3cb16": {
            "singleVisual": {}
          },
          "9f489283587461417621": {
            "singleVisual": {
              "display": {
                "mode": "hidden"
              }
            }
          }
        }
      }
    }
  }
}
```

Paired "Show table" bookmark MUST store inverse state for **both** visuals. Same for detail panels: include panel shape, text, controls, close button in both show + hide bookmarks.

## Current page

Save + apply page:

```json
"options": {
  "suppressActiveSection": false
},
"explorationState": {
  "activeSection": "fb1f349df66655761237"
}
```

Keep user on current page → `suppressActiveSection: true`; `activeSection` may remain as captured metadata but isn't applied.

Every key under `explorationState.sections` MUST be existing page ID.

## Filter and slicer state

Data-enabled bookmarks restore filters at all 3 scopes. Current Desktop PBIR stores them in `byExpr` arrays:

| Filter scope | Bookmark state path |
|---|---|
| Report | `explorationState.filters.byExpr[]` |
| Page | `explorationState.sections.<pageId>.filters.byExpr[]` |
| Visual | `explorationState.sections.<pageId>.visualContainers.<visualId>.filters.byExpr[]` |

Bookmark for current live filter → same filter `name`, `type`, expression, predicate as matching `filterConfig.filters[]` entry at that scope. Desktop snapshots may legitimately keep saved filter entries after live filter card removed → don't reject existing snapshot solely because `name` absent from current `filterConfig`. Verified categorical entry:

```json
"filters": {
  "byExpr": [
    {
      "name": "Filter4f088dcd17c3495bb785",
      "type": "Categorical",
      "filter": {
        "Version": 2,
        "From": [
          {
            "Name": "c",
            "Entity": "Company",
            "Type": 0
          }
        ],
        "Where": [
          {
            "Condition": {
              "In": {
                "Expressions": [
                  {
                    "Column": {
                      "Expression": {
                        "SourceRef": {
                          "Source": "c"
                        }
                      },
                      "Property": "Company"
                    }
                  }
                ],
                "Values": [
                  [
                    {
                      "Literal": {
                        "Value": "'Contoso'"
                      }
                    }
                  ]
                ]
              }
            }
          }
        ]
      },
      "expression": {
        "Column": {
          "Expression": {
            "SourceRef": {
              "Entity": "Company"
            }
          },
          "Property": "Company"
        }
      },
      "howCreated": 1
    }
  ]
}
```

Top-level `expression` → `SourceRef.Entity`; exprs inside `filter.Where` → `SourceRef.Source` w/ alias from `filter.From`. `howCreated: 1` = user-created filter card. Desktop may also capture generated visual field cards w/ `howCreated: 0`; preserve when copying Desktop state, but not authored filter predicates.

Do not use `filters.byName` for new bookmark filter state: schema-validates but Desktop silently restores filter as `(All)`.

Data-on bookmarks restore full captured data state, not one isolated scope. Bookmark demoing report/page/visual filter should explicitly capture other scopes as selected vals or `(All)`. Do not promise separate filter-scope bookmarks compose independently; switching can reset unspecified scopes.

Slicer selections stay under slicer's `singleVisual.objects.merge.general[].properties.filter.filter`. See `filters.md`, `slicers.md`.

Visibility-only bookmarks → omit filter state, `suppressData: true`.

## Bookmark buttons

Wire `actionButton` via `visual.visualContainerObjects.visualLink`:

```json
"visualContainerObjects": {
  "visualLink": [
    {
      "properties": {
        "show": {
          "expr": {
            "Literal": {
              "Value": "true"
            }
          }
        },
        "type": {
          "expr": {
            "Literal": {
              "Value": "'Bookmark'"
            }
          }
        },
        "bookmark": {
          "expr": {
            "Literal": {
              "Value": "'32e6a5dec73817815177'"
            }
          }
        }
      }
    }
  ]
}
```

Target = bookmark `name`, not `displayName`. Validator: `PBIR_BOOKMARK_ACTION_TARGET_MISSING` (target prop absent), `PBIR_BOOKMARK_ACTION_REF_MISSING` (named bookmark missing).

Full button structure + state formatting → `button.md`.

## Bookmark navigator

`bookmarkNavigator` = no-data-role visual rendering report bookmarks. Its bookmark-group binding isn't a plain string literal in all Desktop versions. Until CLI exposes typed encoder:

- Preserve existing Desktop-authored navigator.
- Copy known-good navigator only within same report + group structure.
- Do not guess `bookmarks.bookmarkGroup` expr shape.
- Prefer explicit `actionButton` bookmark actions for new authoring.

## Validation diagnostics

`powerbi-report-author validate` codes:

| Code | Meaning |
|---|---|
| `PBIR_BOOKMARKS_METADATA_MISSING` | Bookmark files exist w/o `bookmarks.json` |
| `PBIR_BOOKMARK_NAME_FILE_MISMATCH` | `name` ≠ file name |
| `PBIR_BOOKMARK_NAME_DUPLICATE` | Multiple files declare same name |
| `PBIR_BOOKMARK_INDEX_REF_MISSING` | Index/group refs missing bookmark |
| `PBIR_BOOKMARK_INDEX_DUPLICATE_REFERENCE` | Bookmark >1× in index |
| `PBIR_BOOKMARK_FILE_NOT_INDEXED` | File not in index |
| `PBIR_BOOKMARK_PAGE_REF_MISSING` | State refs missing page |
| `PBIR_BOOKMARK_VISUAL_REF_MISSING` | Target/section refs missing visual |
| `PBIR_BOOKMARK_ACTION_TARGET_MISSING` | Action has no target |
| `PBIR_BOOKMARK_ACTION_REF_MISSING` | Action targets missing bookmark |

## Desktop verification checklist

After validation passes:

1. Reload in Desktop.
2. All bookmarks in expected order/group.
3. Exercise each from neutral state.
4. Exercise every pair both directions: A → B → A.
5. Change slicers before visibility bookmark → confirm they stay changed.
6. Show/hide groups include every panel component.
7. Current page behavior = intended nav.
8. Click every bookmark button; check enabled.
9. Save, reload, repeat → catch Desktop normalization issues.

## Anti-patterns

| Anti-pattern | Result | Fix |
|---|---|---|
| File name ≠ bookmark `name` | Broken identity + index refs | One exact ID in both |
| File omitted from `bookmarks.json` | Not exposed in report | Add direct or as group child |
| Visibility bookmark w/ Data on | Slicers/filters reset | `suppressData: true` |
| Toggle saves only shown visual | Reverse leaves both visible/hidden | Explicit state for both sides |
| Page/visual display names | Refs don't resolve | Raw PBIR `name` IDs |
| Button targets `displayName` | Button disabled | Target bookmark `name` |
| Guessing navigator group encoding | Navigator ignores group or fails schema | Preserve Desktop-authored navigator |
