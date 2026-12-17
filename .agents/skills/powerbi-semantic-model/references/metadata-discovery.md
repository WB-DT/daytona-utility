# Semantic Model Metadata Discovery — DAX INFO Functions

Read-only DAX metadata queries via `INFO.VIEW.*` + `INFO.*` rowsets. Use when discovering via **DAX INFO functions** instead of `powerbi-modeling-mcp` get/list tools.

## Recommended Discovery Order

1. [Scope Estimation Queries](#scope-estimation-queries) → table/column/measure/relationship counts before deep discovery.
2. `INFO.VIEW.TABLES()` → fast table inventory.
3. `INFO.VIEW.COLUMNS()` + `INFO.VIEW.MEASURES()` → semantic details.
4. `INFO.VIEW.RELATIONSHIPS()` → validate joins + filter behavior.
5. Deeper patterns only if needed object not covered by `INFO.VIEW.*`.

## Metadata Object → INFO Function Map

| Metadata Object | Primary INFO functions |
|---|---|
| Model | `INFO.MODEL` |
| Tables | `INFO.VIEW.TABLES` |
| Columns | `INFO.VIEW.COLUMNS`, `INFO.GROUPBYCOLUMNS`, `INFO.RELATEDCOLUMNDETAILS` |
| Measures | `INFO.VIEW.MEASURES`, `INFO.FORMATSTRINGDEFINITIONS`, `INFO.DETAILROWSDEFINITIONS` |
| Relationships | `INFO.VIEW.RELATIONSHIPS` |
| Partitions | `INFO.PARTITIONS`, `INFO.EXPRESSIONS`, `INFO.QUERYGROUPS`, `INFO.REFRESHPOLICIES`, `INFO.DATACOVERAGEDEFINITIONS` |
| Expressions/Parameters | `INFO.EXPRESSIONS` |
| Security roles & permissions | `INFO.ROLES`, `INFO.TABLEPERMISSIONS`, `INFO.COLUMNPERMISSIONS` |
| Hierarchies | `INFO.HIERARCHIES`, `INFO.LEVELS`, `INFO.ATTRIBUTEHIERARCHIES`, `INFO.VARIATIONS` |
| Calculation groups/items | `INFO.CALCULATIONGROUPS`, `INFO.CALCULATIONITEMS` |
| Perspectives | `INFO.PERSPECTIVES`, `INFO.PERSPECTIVETABLES`, `INFO.PERSPECTIVECOLUMNS`, `INFO.PERSPECTIVEHIERARCHIES`, `INFO.PERSPECTIVEMEASURES` |
| Calendars | `INFO.CALENDARS`, `INFO.CALENDARCOLUMNGROUPS`, `INFO.CALENDARCOLUMNREFERENCES` |
| Cultures | `INFO.CULTURES` |
| Object translations | `INFO.OBJECTTRANSLATIONS` |
| Functions | `INFO.USERDEFINEDFUNCTIONS` |
| Dependencies / lineage | `INFO.DEPENDENCIES`, `INFO.CHANGEDPROPERTIES`, `INFO.EXCLUDEDARTIFACTS` |
| Storage internals / size | `INFO.STORAGETABLES`, `INFO.STORAGETABLECOLUMNS`, `INFO.STORAGETABLECOLUMNSEGMENTS`, `INFO.COLUMNSTORAGES`, `INFO.PARTITIONSTORAGES`, `INFO.TABLESTORAGES` |

## Scope Estimation Queries

```dax
// Probe object counts to estimate metadata scope before deep discovery
EVALUATE
ROW(
    "TableCount", COUNTROWS(INFO.VIEW.TABLES()),
    "ColumnCount", COUNTROWS(INFO.VIEW.COLUMNS()),
    "MeasureCount", COUNTROWS(INFO.VIEW.MEASURES()),
    "RelationshipCount", COUNTROWS(INFO.VIEW.RELATIONSHIPS())
)
```

## Narrowing Results (Projection + Filtering)

```dax
// Pull only needed columns for a single table to reduce output volume
EVALUATE
SELECTCOLUMNS(
    FILTER(INFO.VIEW.COLUMNS(), [Table] = "YourTableName"),
    "Column Alias", [Name],
    "DataType", [DataType]
)
```

## Ordering Results

`ORDER BY` must ref column name **as in query output**, not underlying `INFO.*` source column:

- **Without `SELECTCOLUMNS`** → original INFO column name (e.g. `ORDER BY [Name]` on `INFO.VIEW.TABLES()`).
- **With `SELECTCOLUMNS`** → projection renames; `ORDER BY` **must use the alias**. Original name (e.g. `[Name]` after projecting to `"Column Alias"`) fails: column gone from result.

```dax
// CORRECT: order by the alias defined in SELECTCOLUMNS
EVALUATE
SELECTCOLUMNS(
    FILTER(INFO.VIEW.COLUMNS(), [Table] = "YourTableName"),
    "Column Alias", [Name],
    "DataType", [DataType]
)
ORDER BY [Column Alias] ASC

// WRONG: [Name] does not exist in the projected result (it was aliased to "Column Alias")
EVALUATE
SELECTCOLUMNS(
    FILTER(INFO.VIEW.COLUMNS(), [Table] = "YourTableName"),
    "Column Alias", [Name],
    "DataType", [DataType]
)
ORDER BY [Name] ASC
```

## Dependency Discovery

### Dependency rowset for a DAX query

```dax
// Returns dependency graph for the query payload
DEFINE
VAR _Query = "EVALUATE SUMMARIZECOLUMNS('Date'[Year], 'Product'[Color], ""Sales"", [Sales])"
EVALUATE
INFO.DEPENDENCIES("QUERY", _Query)
```

### Dependency rowset scoped to a measure

```dax
// Adjust values to your model object names
EVALUATE
FILTER(
    INFO.DEPENDENCIES(),
    [OBJECT_TYPE] = "MEASURE"
        && [TABLE] = "Sales"
        && [OBJECT] = "Total Sales"
)
```

### Reverse dependencies (what references a measure?)

```dax
// Use when dependency columns are exposed in your engine rowset
EVALUATE
FILTER(
    INFO.DEPENDENCIES(),
    [REFERENCED_OBJECT_TYPE] = "MEASURE"
        && [REFERENCED_TABLE] = "Sales"
        && [REFERENCED_OBJECT] = "Total Sales"
)
```

> Dependency rowset column names vary by engine/version; validate fields w/ unfiltered probe first.

## Complete INFO Function Catalog

> **Warning:** Run only if needed object not returned by frequently used functions.

Enumerates all `INFO.*` functions exposed in active engine/version.

```dax
EVALUATE
SELECTCOLUMNS(
    FILTER(
        INFO.FUNCTIONS(),
        LEFT([FUNCTION_NAME], 5) = "INFO."
    ),
    [FUNCTION_NAME]
)
```

## Reference queries

```dax
// Detailed model metadata
EVALUATE
INFO.MODEL()
```

```dax
// Partition of a table
EVALUATE
FILTER(INFO.PARTITIONS(), [TableID] == 123)
```

```dax
// Probe output schema of an INFO function (returns column names and types with zero data rows)
EVALUATE
TOPN(0, INFO.VIEW.COLUMNS())
```

```dax
// Object translations metadata
EVALUATE
INFO.OBJECTTRANSLATIONS()
```

## Troubleshooting

- **Advanced INFO functions return permission errors**
  - **Issue:** `INFO.*` queries fail w/ authorization/privilege errors.
  - **Cause:** Many `INFO.*` need elevated model permissions beyond read.
  - **Fix:** Start w/ `INFO.VIEW.*` for read-oriented discovery.
- **Metadata output volume is too large for focused analysis**
  - **Issue:** Full rowsets → too many props, crowd context.
  - **Cause:** Unbounded `INFO.VIEW.*`/`INFO.*` return broad object/prop surfaces.
  - **Fix:** [Scope Estimation Queries](#scope-estimation-queries) → estimate scope + inspect output schemas; then narrow per [Narrowing Results (Projection + Filtering)](#narrowing-results-projection--filtering).
- **Do not use `INFO` DAX functions to retrieve role memberships**
  - **Issue:** `INFO.ROLEMEMBERSHIPS()` returns empty/incomplete.
  - **Cause:** Members assigned at service level (Entra ID) post-deploy, not in model definition → DAX `INFO` can't reliably surface them.
  - **Fix:** Redirect to [Manage role membership documentation](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security#manage-role-membership).
