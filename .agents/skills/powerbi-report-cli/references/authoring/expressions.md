# Expressions — Semantic Query Trees

## Contents

- [Expression Tree Templates](#expression-tree-templates)
  - [Entity Source Expression](#entity-source-expression)
  - [Column Expression](#column-expression)
  - [Measure Expression](#measure-expression)
  - [NativeVisualCalculation Expression](#nativevisualcalculation-expression)
  - [NativeMeasure Expression](#nativemeasure-expression)
  - [Hierarchy Level Expression](#hierarchy-level-expression)
  - [Aggregation Expression](#aggregation-expression)
  - [ScopedEval Expression](#scopedeval-expression)
  - [Comparison Expression](#comparison-expression)
  - [Not Expression](#not-expression)
  - [Contains/StartsWith Expression](#containsstartswith-expression)
  - [In Expression](#in-expression)
  - [Visual Query Projection](#visual-query-projection)
  - [Sort Definition](#sort-definition)
  - [Expansion state](#expansion-state)
- [Filters](#filters)


> Referenced from SKILL.md. Expression tree templates for visual queries (`queryState`) + sort definitions. **Filter** templates (Categorical, Range, etc.) → **references/authoring/filters.md § Add a Filter**.

## Expression Tree Templates

All data field refs in `queryState`, `filterConfig`, `sortDefinition` use Semantic Query expression tree format. Canonical patterns:

### Entity Source Expression
References table (entity) in semantic model:
```json
{
  "Name": "<alias>",
  "Entity": "<Table>",
  "Type": 0
}
```

### Column Expression
References column of table (entity):
```json
{
  "Column": {
    "Expression": {
      "SourceRef": { "Entity": "<TableName>" }
    },
    "Property": "<ColumnName>"
  }
}
```

### Measure Expression
References semantic-model measure:
```json
{
  "Measure": {
    "Expression": {
      "SourceRef": { "Entity": "<TableName>" }
    },
    "Property": "<MeasureName>"
  }
}
```

### NativeVisualCalculation Expression

Visual calculation = DAX embedded in one visual's query; exists only on that visual, customizable w/o semantic-model measure.

Add as another projection in same query role as its input:

```json
"Y": {
  "projections": [
    {
      "field": {
        "Measure": {
          "Expression": {
            "SourceRef": {
              "Entity": "Expenditure Statistics"
            }
          },
          "Property": "Arrivals per month"
        }
      },
      "queryRef": "Expenditure Statistics.Arrivals per month",
      "nativeQueryRef": "Arrivals per month"
    },
    {
      "field": {
        "NativeVisualCalculation": {
          "Language": "dax",
          "Expression": "MOVINGAVERAGE([Arrivals per month], 3)",
          "Name": "Moving average"
        }
      },
      "queryRef": "select",
      "nativeQueryRef": "Moving average"
    }
  ]
}
```

Desktop visual-calculation functions:

- `RUNNINGSUM()`
- `MOVINGAVERAGE()`
- `PREVIOUS()`
- `NEXT()`
- `FIRST()`
- `LAST()`
- `RANGE()`
- `EXPAND()`
- `COLLAPSE()`

Rules:

- `Language` must be `"dax"`.
- `Expression` = visual-calculation DAX.
- `Name` = display name; should match `nativeQueryRef`.
- References only columns, measures, calculations already projected on same visual.
- Not reusable by other visuals; not referenceable by semantic-model measures.
- Relationship-dependent functions (`RELATED`, `RELATEDTABLE`, `USERELATIONSHIP`) unsupported.

### NativeMeasure Expression

Inline DAX in report query; unlike `Measure`, no existing semantic-model measure referenced.

```json
{
  "NativeMeasure": {
    "Language": "dax",
    "Expression": "\"Sales for \" & SELECTEDVALUE('Date'[Year])",
    "DataType": 1,
    "ProposedName": "Dynamic Title"
  }
}
```

Rules:

- `Language` must be `"dax"`.
- `Expression` = DAX expression.
- `DataType` = expected result type.
- `title.text` → text-returning expression.
- Support depends on host/query pipeline; model `Measure` generally safer.

### Hierarchy Level Expression
```json
{
  "HierarchyLevel": {
    "Expression": {
      "Hierarchy": {
        "Expression": {
          "SourceRef": { "Entity": "<TableName>" }
        },
        "Hierarchy": "<HierarchyName>"
      }
    },
    "Level": "<LevelName>"
  }
}
```

### Aggregation Expression
Wraps column w/ aggregation function:
```json
{
  "Aggregation": {
    "Expression": {
      "Column": {
        "Expression": {
          "SourceRef": { "Entity": "<TableName>" }
        },
        "Property": "<ColumnName>"
      }
    },
    "Function": 0
  }
}
```
Aggregation Function values: `0`=Sum, `1`=Avg, `2`=Count, `3`=Min, `4`=Max,
`5`=CountNonNull, `6`=Median, `7`=StdDev, `8`=Var

### ScopedEval Expression

Evaluates expression at specific grouping scope, not visual's default scope.

```json
{
  "ScopedEval": {
    "Expression": {
      "Measure": {
        "Expression": {
          "SourceRef": {
            "Entity": "Sales"
          }
        },
        "Property": "Dynamic Title"
      }
    },
    "Scope": [
      {
        "Column": {
          "Expression": {
            "SourceRef": {
              "Entity": "Geography"
            }
          },
          "Property": "Region"
        }
      }
    ]
  }
}
```

Rules:

- `Expression` = value evaluated.
- `Scope` = non-empty array of column expressions only.
- Scope columns must be available to visual query.
- Mainly for matrix/grouped data + CF.
- Ordinary dynamic visual title → model `Measure`; `ScopedEval` only when evaluation at particular grouping level req.

### Comparison Expression
Compares two values:
```json
{
  "Comparison": {
    "ComparisonKind": 0,
    "Left": {
      /* column/hierarchy/measure expression */
    },
    "Right": {
      "Literal": {
        "Value": "<Value>" /* "null" for blank value, "''" for empty text only value */
      }
    }
  }
}
```

ComparisonKind values: `0`=Equal, `1`=GreaterThan, `2`=GreaterThanOrEqual, `3`=LessThan, `4`=LessThanOrEqual

### Not Expression

```json
{
  "Not": {
    "Expression": {
      /* Comparison/Contains/StartsWith/In expression */
    }
  }
}
```
"Not" + "GreaterThan" = "LessThanOrEqual"

### Contains/StartsWith Expression

```json
{
  "Contains": { /* StartsWith for StartsWith Expression */
    "Left": {
      /* column/hierarchy/measure expression */
    },
    "Right": {
      "Literal": {
        "Value": "<Value>"
      }
    }
  }
}
```
Text values only

### In Expression

```json
{
  "In": {
    "Expressions": [
      {
        "Column": {
          "Expression": { "SourceRef": { "Source": "<alias>" } },
          "Property": "<Column>"
        }
      }
    ],
    "Values": [
      [{ "Literal": { "Value": "'<value>'" } }],
      [{ "Literal": { "Value": "'<value2>'" } }]
    ]
  }
}
```

### Visual Query Projection
Each field well role = array of projections; each binds data field to visual:
```json
{
  "field": { /* Column/Measure/Aggregation/Hierarchy expression from above */ },
  "queryRef": "<Entity>.<Property>",
  "nativeQueryRef": "<Property>",
  "active": true
}
```
- `queryRef`: unique per visual. Simple refs: `Entity.Property`; aggregated columns: `CountNonNull(Entity.Property)` etc.
- `nativeQueryRef`: usually Property name. Duplicated across roles → append number (e.g. `Sales1`).
- `active`: drill hierarchies only; currently active level = `true`.

### Sort Definition

`sortDefinition` = prop of **`query`** object (`visual.query.sortDefinition`). All schema versions (2.2.0+). Use to sort bar charts by value desc → "Top N" charts display correctly.

```json
// Add inside: visual.query (sibling of queryState)
"sortDefinition": {
  "sort": [
    {
      "field": { /* Column or Measure expression */ },
      "direction": "Descending"
    }
  ],
  "isDefaultSort": false
}
```

- Direction: `"Ascending"` or `"Descending"`.
- `isDefaultSort`: `false` → PBI treats as user-explicit, won't auto-override. `true`/omitted → PBI may change sort to visual type default.

**Known Limitations:**
- `sortDefinition` orders **measure values**, not category axis. Text categories (e.g. Month Name, Quarter Name) always sort **alphabetically** regardless ("April" < "January").
- Chronological time axis → **Date column** or **numeric column** (Month Number, Quarter Number) as Category — never text month/quarter names.
- Model `sortByColumn` on text column (e.g. Month Name by Month Number) → PBI respects it. PBIR `sortDefinition` can't create/override `sortByColumn` — must exist in TMDL model definition.

---

### Expansion state

Which hierarchy nodes expanded/collapsed. Only for visuals w/ hierarchy structure (matrix w/ Row/Column hierarchies, hierarchy slicer). No hierarchy → omit `expansionStates` entirely.

- **`roles`** — query roles containing hierarchy (e.g. `["Rows"]` matrix, `["Values"]` slicer)
- **`levels`** — one entry per hierarchy level; `queryRefs` must match a `queryRef` in visual query; `identityKeys` reference field expressions; `isCollapsed` / `isPinned` = default UI state
- **`root.children`** — data values user toggled open; each child: `identityValues` (literal vals identifying node) + `isToggled: true`; nested `children` = deeper expansions

```json
{
  "expansionStates": [ // Defines the specific data points that are expanded
    {
      "roles": [
        "Values"
      ],
      "levels": [
        {
          "queryRefs": [ // Which fields in the query does this relate to - must match a queryRef in the query above
            "Brand.BrandName"
          ],
          "isCollapsed": true,
          "identityKeys": [
            {
              /* Hierarchy level/Column/Measure/Aggregation expressions from the expression in the query above*/
            }
          ],
          "isPinned": true
        },
      ],
      "root": { // Defines the specific values that are expanded for each field in the hierarchy
        "children": [
          {
            "identityValues": [
              {
                "Literal": {
                  "Value": "'A. Datum'"
                }
              }
            ],
            "isToggled": true,
            "children": [
              {
                "identityValues": [
                  {
                    "Literal": {
                      "Value": "'N'"
                    }
                  }
                ],
                "isToggled": true
              }
            ]
          },
          {
            "identityValues": [
              {
                "Literal": {
                  "Value": "null"
                }
              }
            ],
            "isToggled": true,
            "children": [
              {
                "identityValues": [
                  {
                    "Literal": {
                      "Value": "null"
                    }
                  }
                ],
                "isToggled": true
              }
            ]
          }
        ]
      }
    }
  ]
}
```

## Filters

Filter templates (Categorical, Range, Inverted, TopN, etc.) → **references/authoring/filters.md § Add a Filter**. Expression trees above (Column, Measure, Aggregation) used inside filter `field` + `Where` conditions.
