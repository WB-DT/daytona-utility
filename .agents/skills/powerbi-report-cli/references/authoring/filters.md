# Filters authoring Workflows & Examples

## Contents

- [Add a Filter](#add-a-filter)
  - [Filter Types](#filter-types)
  - [Categorical Filter (In-list)](#categorical-filter-in-list)
  - [Inverted Selection (Exclude)](#inverted-selection-exclude)
  - [Exclude/Include Filter](#excludeinclude-filter)
  - [Range Filter](#range-filter)
  - [Advanced Filter](#advanced-filter)
  - [TopN Filter](#topn-filter)
  - [Relative Date/Time filter](#relative-datetime-filter)
- [References](#references)


> From SKILL.md. Read when creating/modifying filters. Expressions ref → **references/authoring/expressions.md**
>
> **Filter pane / card appearance** (panel colors, fonts, Applied/Available styling, pane width) → stored in `page.json → objects.outspacePane` / `filterCard`, separate from `filterConfig` below. See `filter-pane.md` (see `filter-pane.md`).

## Add a Filter

3 levels: report (`report.json`), page (`page.json`), visual (`visual.json`). All use same `filterConfig.filters` array.

### Filter Types
| Type | Description |
|------|-------------|
| `Categorical` | Discrete value selection (in-list) |
| `Range` | Numeric or date range |
| `Advanced` | Custom condition expressions |
| `TopN` | Top/Bottom N by measure |
| `RelativeDate` | Relative date (e.g. "Last 30 days") |
| `RelativeTime` | Relative time range |
| `Exclude` | Exclude specific data point |
| `Include` | Include specific data point |

### Categorical Filter (In-list)
```json
{
  "name": "Filter<24hexchars>",
  "field": {
    "Column": {
      "Expression": { "SourceRef": { "Entity": "<Table>" } },
      "Property": "<Column>"
    }
  },
  "type": "Categorical",
  "filter": {
    "Version": 2,
    "From": [
      { /* Entity Source Expression */ }
    ],
    "Where": [
      {
        "Condition": {
          /* In Expression */
        }
      }
    ]
  },
  "howCreated": "User" // must have
}
```
**⚠️ Critical**: in `filter.Where` condition, `SourceRef` uses `"Source"` (alias from `From`), NOT `"Entity"`. Top-level `field` uses `"Entity"`. `powerbi-report-author validate` flags entity refs in `Where` w/ `PBIR_FILTER_ENTITY_IN_WHERE`. Inventory all filters (report / page / visual scopes): `powerbi-report-author preview-filters <path-to-.Report-dir>`. Each entry returns only `{ path, scope, name, type, displayName?, isHiddenInViewMode?,
isLockedInViewMode? }` → open file at `path` for actual predicates (`filter.Where`), `From` sources, `howCreated`.

### Inverted Selection (Exclude)

Exclude values → **two** changes req:

1. **Filter condition** — wrap `In` w/ `Not` in `Where`:
```json
"Where": [
  {
    "Condition": {
      "Not": {
        "Expression": {
          "In": {
            "Expressions": [{ /* Column Expression */ }],
            "Values": [
              [{ "Literal": { "Value": "<excluded-value>" } }]
            ]
          }
        }
      }
    }
  }
]
```

2. **Slicer interaction state** — set `isInvertedSelectionMode` in slicer `objects.data` → Desktop treats future checkbox clicks as subtracting from "all selected" base:
```json
"objects": {
  "data": [{
    "properties": {
      "isInvertedSelectionMode": {
        "expr": { "Literal": { "Value": "true" } }
      }
    }
  }]
}
```

### Exclude/Include Filter
```json
{
  "name": "Filter<24hexchars>",
  "type": "Include", // Will be "Exclude" for exclude filter
  "filter": {
    "Version": 2,
    "From": [
      {
        /* Entity Source Expression */
      }
    ],
    "Where": [
      {
        "Condition": {
          "In": {
            "Expressions": [
              {
                /* Column Expression */
              }
            ],
            "Values": [
              [
                {
                  "Literal": {
                    "Value": "<Value>"
                  }
                }
              ]
            ]
          }
        }
      }
    ]
  },
  "howCreated": "Include" // Will be "Exclude" for exclude filter
}
```

### Range Filter
```json
{
  "name": "Filter<24hexchars>",
  "field": { /* Column expression */ },
  "type": "Advanced",
  "filter": {
    "Version": 2,
    "From": [{ /* Entity Source Expression */ }],
    "Where": [{
      "Condition": {
        "Between": {
          "Expression": {
            "Column": {
              "Expression": { "SourceRef": { "Source": "<alias>" } },
              "Property": "<Column>"
            }
          },
          "LowerBound": { "Literal": { "Value": "100D" } },
          "UpperBound": { "Literal": { "Value": "500D" } }
        }
      }
    }]
  },
  "howCreated": "User" // must have
}
```

### Advanced Filter
Logical (AND/OR) + comparison ops (e.g. contains, greater than, before) → dynamically include/exclude data

```json
{
  "name": "Filter<24hexchars>",
  "field": { /* Column expression */ },
  "type": "Advanced",
  "filter": {
    "Version": 2,
    "From": [{ /* Entity Source Expression */ }],
    "Where": [{
      "Condition": {
        "And": {
            "Left": { /* Comparison/Not/Contains/StartsWith Expression */},
            "Right": {/* Comparison/Not/Contains/StartsWith Expression */}
        }
      }
    }]
  },
  "howCreated": "User" // must have
}
```
Condition can be And/Or.

### TopN Filter
```json
{
  "name": "Filter<24hexchars>",
  "field": {
    "Column": {
      "Expression": {
        "SourceRef": {
          "Entity": "<Table>"
        }
      },
      "Property": "<Column>"
    }
  },
  "type": "TopN",
  "filter": {
    "Version": 2,
    "From": [
      {
        "Name": "subquery",
        "Expression": {
          "Subquery": {
            "Query": {
              "Version": 2,
              "From": [
                {
                  /* Entity Source Expression */
                }
              ],
              "Select": [
                {
                  "Column": {
                    /* Column Expression */
                  },
                  "Name": "field"
                }
              ],
              "OrderBy": [
                {
                  "Direction": 2,
                  "Expression": {
                    /* Aggregation Expression */
                  }
                }
              ],
              "Top": 5
            }
          }
        },
        "Type": 2
      },
      {
        "Name": "<alias>",
        "Entity": "<Table>",
        "Type": 0
      }
    ],
    "Where": [
      {
        "Condition": {
          "In": {
            "Expressions": [
              {
                /* Column Expression */
              }
            ],
            "Table": {
              "SourceRef": {
                "Source": "subquery"
              }
            }
          }
        }
      }
    ]
  },
  "howCreated": "User" // must have
}
```
**⚠️ Critical:**
- TopN = **visual-level** only, not page/report-level.
- Only on normal column or measure field.
- `OrderBy.Expression` **must use `Aggregation` expression** (Column wrapped in Sum/Count etc.), **not `Measure` expression**. Measure ref in subquery OrderBy → Desktop error `Cannot read properties of undefined (reading 'accept')` in `SemanticQueryRewriter.rewriteOrderBy`.
- Direction value: `1` = Bottom, `2` = Top.

### Relative Date/Time filter
``` json
{
  "name": "Filter<24hexchars>",
  "field": {
    "Column": {
      "Expression": {
        "SourceRef": {
          "Entity": "<Table>"
        }
      },
      "Property": "<Column>"
    }
  },
  "type": "RelativeDate", // "RelativeTime" for relative time filter only targeting hours/minutes/seconds
  "filter": {
    "Version": 2,
    "From": [
      {
        /* Entity Source Expression */
      }
    ],
    "Where": [
      {
        "Condition": {
          "Between": {
            "Expression": {
              "Column": {
                "Expression": {
                  "SourceRef": {
                    "Source": "<alias>"
                  }
                },
                "Property": "<Column>"
              }
            },
            "LowerBound": {
              "DateSpan": {
                "Expression": {
                  "DateAdd": {
                    "Expression": {
                      "DateAdd": {
                        "Expression": {
                          "Now": {}
                        },
                        "Amount": 1,
                        "TimeUnit": 0
                      }
                    },
                    "Amount": -10,
                    "TimeUnit": 3
                  }
                },
                "TimeUnit": 0
              }
            },
            "UpperBound": {
              "DateSpan": {
                "Expression": {
                  "Now": {}
                },
                "TimeUnit": 0
              }
            }
          }
        }
      }
    ]
  },
  "howCreated": "User" // must have
}
```
TimeUnit values: `0`=Day, `1`=Week, `2`=Month, `3`=Year, `4`=Decade, `5`=Second, `6`=Minute, `7`=Hour

## References
`From` array Type val in filter template: `0`=Table
