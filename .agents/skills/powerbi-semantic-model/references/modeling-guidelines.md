# Semantic Model Modeling Guidelines

Rules for developing against a Power BI semantic model.

## Core Principles

- **Consistency Over Perfection** - existing model → analyze its patterns first, align w/ them.
- **Star schema modeling** - always default: single fact table + denormalized dimensions, clear one-column keys, one-to-many. Deviate only on strong explicit requirement star can't meet. Avoid snowflake dimensions.
- **Explicit measures** - always explicit, never implicit aggregations. Measure aggregates base column (e.g., `SUM('T'[Col])`, `AVERAGE`, `COUNT`) → also `isHidden = true` on that column. Suggest model prop `discourageImplicitMeasures`.
- **Lean models** - only columns/tables needed for analysis; remove unused → small + fast.
- **Memory awareness** - high-cardinality columns (GUIDs, transaction IDs, composite keys, unsplit DateTime) = biggest memory cost. Every column costs memory even if unused. Unsure → ask user if column really required.

## Naming Conventions

**General Rules**

- Readable casing w/ spaces; no `CamelCase`, `snake_case`, `UPPER_CASE`
- Business-friendly: `Sales`, `Product`, `Customer`. No technical terms `Fact`, `Dim`, `DIM_`, `FACT_`, `STG_`
- Spell words out; no abbreviations/acronyms unless universal in domain (e.g., YTD, MTD, QTD). Acronym used → define in object `description`
- No emojis, tabs, line breaks, non-standard chars; no leading/trailing space

Full rules → [naming-conventions.md](naming-conventions.md).

## Tables

Table = Columns + Measures + Partitions (query to data source).

**Table Creation Rules:**

**DO:**
- Create partition + source query first. Direct Lake → [Direct Lake Modeling Guidelines](direct-lake-guidelines.md).
- Manually create all req columns w/ proper data types. `sourceColumn` must = column name from partition query.
- Default: M partition source, import mode, unless Direct Lake model.
- `description` on tables: purpose + grain.
- Every table ≥ 1 relationship (except utility tables).

**DON'T:**
- Power Query M code for Direct Lake tables.
- Shared named expressions for table query.
- Orphan tables w/o clear reason.


## Table partitions

| Partition source type                  | Storage mode                  | Typical usage                                                                                                                       |
| -------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| M (MPartitionSource)                   | Import/DirectQuery            | Default. Query = Power Query (M).                                                                                                    |
| Entity (EntityPartitionSource)         | DirectLake                    | No M expression. Connects table to data source entity, e.g. Lakehouse table.                                                         |
| Calculated (CalculatedPartitionSource) | Import                        | Calculated tables; query = DAX expression.                                                                                           |

## Table Columns

**DO:**
- `sourceColumn` must map to partition source expression; every data column needs one.
- `dataType` defined, except calculated tables (inferred from DAX).
  - Efficient types (case-sensitive):
    - `Int64`: Keys and identifiers
    - `Decimal`: Currency and precise numbers (limited to 4 decimal digits)
    - `String`: Text data
    - `DateTime`: Dates and timestamps
    - `Boolean`: True/false values
  - **Avoid `Double` (floating point)** → roundoff errors + slower. Use `Decimal` or `Int64`.
- Hide technical columns: `IsHidden = true`, e.g. IDs, foreign keys, system columns.
- Hide columns aggregated in measures (measure = user-facing interface).
- Split combined DateTime → separate Date + Time; time precision → near-unique cardinality, big dictionary.
- Watch high-cardinality text (GUIDs, transaction IDs, composite string keys) → inflate dictionary, hurt compression. Only for relationships → consider integer surrogates in source.
- Non-aggregatable numerics → `SummarizeBy = None`, e.g. IDs, phone numbers, postal codes, year, month number, day of week.
- `isAvailableInMdx = false` on hidden columns not used as `SortByColumn`, not in user hierarchies, not in variations → saves memory + processing.
- `dataCategory` for geographic columns (e.g., `City`, `Country`, `Continent` → `dataCategory: "City"`, `"Country"`, etc.) + latitude/longitude.
- Flag/boolean columns (names starting "Is" / ending "Flag") → prefer `String` "Yes"/"No" for readability, or keep `Boolean`.
- `sortByColumn` for text needing non-alphabetical sort (e.g., month names by month number). Sort column must exist + `isAvailableInMdx` not `false`.
- Always ref columns w/ table name, e.g. `'Table Name'[Column Name]`.

**DON'T:**
- Columns not matching partition source column in both name + data type.
- `Double` (see above).
- Visible foreign key columns; always hide.
- Columns unreferenced by any measure, relationship, report visual → waste memory, slow refresh.
- > ~30 visible columns per table → usually denormalization issue; consider splitting into star schema dimensions.

## Calculated Columns

Evaluated at refresh for every row → use sparingly.

**DO:**
- Prefer measures whenever logic = aggregation.
- Needed → consider pushing computation upstream (Power Query or warehouse) for perf.

**DON'T:**
- Calculated columns that only aggregate/filter → use measure.
- Calculated columns for filter-context-dependent values → measures' job.

## Measures & DAX

> DAX coding patterns, syntax, best practices → [dax-guidelines.md](dax-guidelines.md).

**DO:**
- Explicit measures for aggregatable numeric columns; numeric column hidden + different name.
- Distribute measures across relevant tables (no single "Measures" table).
- Verify referenced columns/tables exist.
- Always set fitting `formatString` (see [Format String Reference](#format-string-reference)).
- `description` explaining business logic, esp. complex calcs.
- `displayFolder` → logical groups within each table.
- **Only when working against a online database**
  - Test new measure w/ simple query.
  - Ensure no errors: run `EVALUATE INFO.MEASURES()`, inspect column `ErrorMessage`.

**DON'T:**
- All measures in one dedicated table.
- Untested measures.
- Set `dataType` — inferred from DAX at runtime.
- Duplicate measures (same DAX expression).
- Measures that only reference other measures (e.g., `[MeasureB] := [MeasureA]`).

### Format String Reference

**Standard Format Strings:**

| Format Type | Format String | Example Output | Notes |
|-------------|---------------|----------------|-------|
| Currency | `"$#,##0.00"` | $1,234.56 |  |
| Percentage | `"0.00%"` | 45.67% | Two decimal places |
| Integer | `"#,##0"` | 1,234 | No decimal places |
| Decimal | `"#,##0.00"` | 1,234.56 | Two decimal places |
| Thousands | `"#,##0,K"` | 1,234K | Abbreviated |
| Millions | `"#,##0,,M"` | 1.23M | Abbreviated |
| No Decimals | `"0"` | 1234 | No thousands separator |
| One Decimal | `"#,##0.0"` | 1,234.5 | One decimal place |

**Special Characters:**
- `#` = Optional digit
- `0` = Required digit
- `,` = Thousands separator
- `.` = Decimal separator
- `%` = Percentage multiplier

**Critical:** every visible measure must have `formatString`.

## Relationships

**DO:**
- Relationships before measures (measures may ref them).
- Default single-direction: `CrossFilteringBehavior = "OneDirection"`.
- Prefer integer keys over string (perf).
- Same `dataType` both sides (mismatch → errors + perf issues).
- Hide FK columns on "many" side (`IsHidden = true`).

**DON'T:**
- Composite keys: NOT supported.
- Do NOT create surrogate keys on Fact tables (memory waste).
- Bi-directional cross-filtering unless strictly necessary (ambiguity + perf). If needed on many-to-many, always verify single-direction.
- Many-to-many unless required → degrades perf. Bi-directional + many-to-many < 30% of total relationships.
- Inactive relationships unless activated via `USERELATIONSHIP` in ≥ 1 measure; else orphaned = incomplete modeling.
- `USERELATIONSHIP` against table w/ Row-Level Security (errors).
- Multiple fact tables → same dimension via different key columns w/o shared conformed dimension → slicers on one fact don't filter other.
- Set `isKey = true` on the primary key column of dimension tables.

## Date/Calendar Table

Req for time intelligence (Last Year, Year-To-Date).

**DO:**
- Existing date table from source (preferred); PowerQuery/M over DAX.
- DAX calculated date table only if no source table.
- Contiguous date range (no gaps).
- `dataCategory` = "Time" on calendar tables.
- Common attributes: Year, Quarter, Month, Day, Week (optional: Day of Week, Month Name).
- `sortByColumn` for text attrs e.g. "Month Name" (by month number, not alphabetical).
- Proper date table exists → disable auto-date tables. Auto date/time creates hidden `LocalDateTable_*` per date column → memory bloat.

**DON'T:**
- Create calendar table if source has one → import it.
- Unsorted month name columns → alphabetical (April, August...) not chronological.

## Hierarchies

**DO:**
- User hierarchies for common drill paths (e.g., Year > Quarter > Month > Day).
- Each level must ref existing column in same table.
- Meaningful level names differing from column names when fitting.

**DON'T:**
- Single-level hierarchies (no drill value).
- Columns from other tables in levels.

## Row-Level Security (RLS)

**DO:**
- Simple RLS filter expressions; push complex logic upstream to warehouse.
- Single-direction relationships on security tables.
- Test RLS filters for correct results.

**DON'T:**
- String functions (`RIGHT`, `LEFT`, `UPPER`, `LOWER`, `FIND`) in RLS expressions → offload to source.

## Descriptions & Documentation

**DO:**
- `description` on all visible tables, columns, measures: make implicit knowledge explicit.
- Non-obvious measures → business rule + when to use vs similar alternatives.
- `displayFolder` on measures → logical groups.

**DON'T:**
- Visible objects w/o descriptions → hurts human discoverability + AI accuracy.
- Descriptions restating name (e.g., `Total Sales` → "The total sales").

## Calculation Groups

**DO:**
- Use for time intelligence variations (YTD, LY, etc.) → avoid measure explosion.
- ≥ 1 calculation item each.
- Clear item names (e.g., `Current`, `YTD`, `PY`, `PY YTD`).

**DON'T:**
- Empty calculation groups.
- Calculation groups when simple variations suffice for few measures.

## Performance Guidelines

**DO:**
- Star over snowflake; no dimension-to-dimension relationships.
- `Int64` relationship keys (faster than `String`).
- Minimize calculated columns → offload to source/warehouse. > 5 calculated columns → review.
- Calculated columns using `RELATED()` → strongly consider moving to source.
- `isAvailableInMdx = false` (see §Table Columns).
- DirectQuery → caution w/ time-intelligence functions (known perf issues); consider pre-calculating in source.
- DirectQuery + Power BI Premium → consider aggregation tables.
- Unpivot pivoted data (e.g., monthly columns Jan, Feb, Mar) → rows, not columns.

**DON'T:**
- `Double` → use `Decimal` or `Int64`.
- Auto-date tables enabled when proper date table exists.
- Unnecessary bi-directional or many-to-many relationships.
- Columns not needed for analysis → remove at source or hide.

## Maintenance

Remove:
- Hidden columns unreferenced by any DAX, relationship, hierarchy, sort-by, RLS.
- Hidden measures unreferenced by any DAX.
- Inactive relationships not activated by any `USERELATIONSHIP`.
- Data sources unreferenced by any partition.
- Empty perspectives (no tables).

Fix referential integrity violations (orphan fact keys missing in dimension tables).

## Parameters

Parameterize data source URLs, server/database names, storage accounts → CI/CD w/o editing each table's M.

**DO:**
- Centralize data source location in parameters, not per-table refs, e.g. `ServerName`, `DatabaseName`.
- Parameter = named expression referenceable in Power Query M.

**DON'T:**
- Change existing models to use parameters unless user asks.

**Example of semantic model using parameters:**

```tmdl
expression Server = "Server01" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]
expression Database = "Server01" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]

ref table TableName

		partition PartitionName = m
			mode: import
			source =
					let
					    Source = Sql.Database(#"Server", #"Database")
                        ...

```
