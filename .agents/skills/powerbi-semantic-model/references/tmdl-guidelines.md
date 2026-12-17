# TMDL Guidelines

Unified TMDL ref: syntax, object types, advanced features, best practices for Power BI semantic model authoring.

---

## TMDL Syntax Rules

- **TMDL uses consistent indentation for nested levels** - one style per file; tabs recommended (matches Power BI tooling). PowerShell strings → `` `t `` for tabs; Bash → `$'\t'` or literal tabs.
- Declare object = TOM type + name: `table Customer`, `column ProductId`, `measure 'Total Sales'`
- Partition/measure default prop assigned after `=` → PowerQuery / DAX expression respectively.
- Names w/ spaces or special chars (`.`, `=`, `:`, `'`) → **single quotes**: `column 'Order Date'`
- Descriptions = `///` **above** object; not `description` prop:
  ```tmdl
  /// Revenue by product category
  measure 'Total Sales' = SUM(Sales[Amount])
  ```
- `//` comments **not supported** in TMDL; allowed only inside Power Query (M) / DAX expression code.
- Do **not** add `lineageTag` on new objects; optional, engine assigns GUIDs on first save.
- Multi-line DAX → triple backticks:
  ```tmdl
  measure 'Profit Margin' = ```
          DIVIDE(
              [Total Revenue] - [Total Cost],
              [Total Revenue]
          )
          ```
      formatString: 0.00%
  ```
- Place **measures before columns** in table definitions
- `formatString` is required on every measure
- Always learn from existing examples and patterns in the code (e.g., existing naming conventions)
  
---

## TMDL File Layout

TMDL uses a folder structure where some objects are defined in separate files:

```
definition.pbism                        <- Semantic model connection settings
definition/database.tmdl                <- Database properties (compatibility level)
definition/model.tmdl                   <- Model properties, table/role/culture refs
definition/relationships.tmdl           <- Named/inactive relationships
definition/functions.tmdl               <- DAX functions
definition/tables/<TableName>.tmdl      <- Tables: columns, measures, partitions, hierarchies, calc groups
definition/roles/<RoleName>.tmdl        <- Security roles
definition/cultures/<locale>.tmdl       <- Translations
definition/perspectives/<Name>.tmdl     <- Perspectives
```

### database.tmdl

The database file **must** start with a `database` object declaration (GUID or name), not a bare property:

```tmdl
database 7124f8d8-6199-44fe-b35d-7f7f06b3e1c6
	compatibilityLevel: 1702
	compatibilityMode: powerBI
	language: 1033
```

> **Critical**: bare `compatibilityLevel:` w/o `database` declaration → `InvalidLineType: Property!` errors.

### model.tmdl

Declares props + refs to all tables, roles, perspectives, cultures. `ref` declarations → engine discovers files:

```tmdl
model Model
	culture: en-US
	defaultPowerBIDataSourceVersion: powerBI_V3	
	sourceQueryCulture: en-US

ref table Sales
ref table Date

ref role RegionalManager

ref perspective 'Internet Sales'

ref cultureInfo en-US
ref cultureInfo fr-FR
```

> **Note**: `defaultPowerBIDataSourceVersion: powerBI_V3` req for Import-mode models; missing → API returns `Import from JSON supported for V3 models only`.

---

## Table Examples by Storage Mode

### Import Table

```tmdl
table Customer

	/// Total number of customers
	measure '# Customers' = COUNTROWS(Customer)
		formatString: #,##0

	column CustomerId
		dataType: int64
		isHidden		
		summarizeBy: none
		sourceColumn: CustomerId

	column 'Customer Name'
		dataType: string
		sourceColumn: CustomerName

	partition Customer = m
		mode: import
		source =
			let
				Source = Sql.Database(#"Server", #"Database"),
				Customer = Source{[Schema="dbo", Item="Customer"]}[Data]
			in
				Customer
```

### Direct Lake Table

```tmdl
expression DL_Lakehouse =
	let
		Source = AzureStorage.DataLake("https://onelake.dfs.fabric.microsoft.com/<WorkspaceId>/<LakehouseId>", [HierarchicalNavigation=true])
	in
		Source

table Sales

	/// Total revenue
	measure 'Total Sales' = ```
			SUMX(
				Sales,
				Sales[Quantity] * Sales[UnitPrice]
			)
			```
		formatString: $ #,##0.00

	column SalesKey
		dataType: int64
		isHidden		
		summarizeBy: none
		sourceColumn: sales_key

	column Quantity
		dataType: int64
		sourceColumn: quantity

	column UnitPrice
		dataType: decimal
		summarizeBy: none
		sourceColumn: unit_price

	partition Sales = entity
		mode: directLake
		source
			entityName: Sales
			schemaName: dbo
			expressionSource: DL_Lakehouse
```

### Field parameter calculated tables

A field parameter is a calculated table with one
`(label, NAMEOF(reference), order)` tuple per selectable field. It has exactly
three calculated columns bound to `[Value1]` (label), `[Value2]` (field), and
`[Value3]` (order). Columns and measures can be mixed in one parameter.

```tmdl
table 'Slice by'

	column 'Slice by Order'
		dataType: int64
		isHidden
		formatString: 0
		summarizeBy: sum
		sourceColumn: [Value3]

	column 'Slice by Fields'
		dataType: string
		isHidden
		summarizeBy: none
		sourceColumn: [Value2]
		sortByColumn: 'Slice by Order'

		extendedProperty ParameterMetadata = {"version":3,"kind":2}

	column 'Slice by'
		dataType: string
		summarizeBy: none
		sourceColumn: [Value1]
		sortByColumn: 'Slice by Order'

		relatedColumnDetails
			groupByColumn: 'Slice by Fields'

	partition 'Slice by' = calculated
		mode: import
		source =
				{
				    ("Product Name", NAMEOF('Product'[Product Name]), 0),
				    ("Revenue", NAMEOF('Internet Sales'[Total Sales Amount]), 1)
				}
```

Parameter named `<P>` → preserve shape:

| Column | Source | Visibility | Purpose |
| --- | --- | --- | --- |
| `<P>` | `[Value1]` | visible | Display label; sorted by order column, grouped by fields column |
| `<P> Fields` | `[Value2]` | hidden | Carries `ParameterMetadata` w/ `"kind": 2`; sorted by order column |
| `<P> Order` | `[Value3]` | hidden | Dense zero-based order; `dataType: int64`, `summarizeBy: sum`, `formatString: 0` |

Per tuple:

- `<order>` zero-based, dense, in field order.
- `NAMEOF` for both columns + measures.
- Escape `"` as `""` in label string literals.
- Escape `'` as `''` in single-quoted table refs.
- Escape `]` as `]]` in bracketed object refs.

Desktop recognizes field parameter only if fields column has `ParameterMetadata` w/ JSON `"kind": 2`.

---

## Relationships

In `relationships.tmdl` or inline in table files.

```tmdl
relationship 'Sales to Date'
	fromColumn: Sales.'Order Date'
	toColumn: Date.Date

/// Inactive - use with USERELATIONSHIP() in DAX
relationship 'Sales - Ship Date to Date'
	isActive: false
	fromColumn: Sales.'Ship Date'
	toColumn: Date.Date
```

### Key Rules

- Relationships **before** dependent measures
- `fromColumn:` = many-side (fact); `toColumn:` = one-side (dimension)
- Default `crossFilteringBehavior: oneDirection`; `bothDirections` only when needed
- `isActive: false` for role-playing dimensions; `USERELATIONSHIP()` in DAX
- Prefer integer over string keys (perf)
- Both sides matching `dataType`
- Hide fact-table FKs (`isHidden: true`)
- No composite keys → single surrogate integer key
- No surrogate keys on fact tables → natural keys where possible

---

## Hierarchies

Declared **inside** table definition; each level → existing column in same table.

```tmdl
table Geography

	column Continent
		dataType: string
		sourceColumn: Continent

	column Country
		dataType: string
		sourceColumn: Country

	column City
		dataType: string
		sourceColumn: City

	hierarchy 'Geography Hierarchy'

		level Continent
			column: Continent

		level Country
			column: Country

		level City
			column: City
```

### Key Rules

- Multiple hierarchies per table OK
- Levels top-down (coarsest → finest)
- Each `level` must ref `column:` existing in same table
- Level names may differ from column names
- `///` descriptions **above** level
- No single-level hierarchies (no drill value)

---

## Calculation Groups

Special table w/ `calculationGroup` + `calculationItem` entries; also needs column (calc group column) + `calculationGroup` partition.

```tmdl
table 'Time Intelligence'

	calculationGroup

		calculationItem Current = SELECTEDMEASURE()

		calculationItem YTD = CALCULATE(SELECTEDMEASURE(), DATESYTD('Date'[Date]))

		calculationItem PY = CALCULATE(SELECTEDMEASURE(), SAMEPERIODLASTYEAR('Date'[Date]))

	column 'Time Intelligence'
		dataType: string

	partition 'Partition_Time Intelligence' = calculationGroup
```

### Key Rules

- `calculationGroup` declared w/ **no name**; keyword only, indented under table
- Each `calculationItem <Name> = <DAX>` indented under `calculationGroup`
- Items overriding measure format → `formatStringDefinition` (not `formatString`)
- `column` name typically = table name
- Partition type must be `= calculationGroup` (not `= m` or `= calculated`)

---

## Security Roles

One file per role in `roles/`; declares access level + per-table DAX filters.

### File: `roles/RegionalManager.tmdl`

```tmdl
/// Access restricted to East region
role RegionalManager
	modelPermission: read

	tablePermission Sales = [Region] = "East"
```

### Key Rules

- `role <Name>` = top-level declaration
- `modelPermission:` req: `read` (most common) or `readRefresh`
- `tablePermission <TableName> = <DAX filter>` → filter restricts rows
- One `tablePermission` per table; multiple tables per role OK
- `model.tmdl` → `ref role <Name>` per role
- New roles: never include `PBI_Id` annotation
- If possible, analyze existing role patterns first

---

## Translations / Cultures

One file per culture in `cultures/`.

### File: `cultures/fr-FR.tmdl`

```tmdl
cultureInfo fr-FR
	translations
		model Model
			table Sales
				caption: Ventes
				column Amount
					caption: Montant
```

### Key Rules

- `cultureInfo <locale>` = top-level declaration (e.g., `fr-FR`, `zh-CN`, `ja-JP`)
- `translations` -> `model Model` -> table/column/measure nesting
- `caption:` = display name, `description:` = tooltips
- `model.tmdl` → `ref cultureInfo <locale>` per culture

---

## Perspectives

One file per perspective in `perspectives/`.

### File: `perspectives/Internet Sales.tmdl`

```tmdl
perspective 'Internet Sales'

	perspectiveTable 'Internet Sales'
		includeAll

	perspectiveTable Customer
		perspectiveColumn 'Marital Status'
		perspectiveColumn Education

	perspectiveTable _Measures
		perspectiveMeasure 'Internet Sales Amount'
```

### Key Rules

- `perspective <Name>` = top-level declaration
- `perspectiveTable <TableName>` per included table
- `includeAll` → every column/measure; else list `perspectiveColumn` / `perspectiveMeasure`
- `model.tmdl` → `ref perspective <Name>` per perspective

---

## DAX User-Defined Functions (UDFs)

Reusable DAX calculations declared in `functions.tmdl`.

Example in `functions.tmdl`:

```tmdl
/// Returns double the input value
function DoubleValue = DoubleValue(Value) = Value * 2

/// Year-to-date cumulative total
function YTDTotal = ```
		YTDTotal(Measure) =
		CALCULATE(
		    Measure,
		    DATESYTD('Date'[Date])
		)
		```
```

### Key Rules

- `function <Name> = <Signature> = <DAX>` for single-line; triple backticks for multi-line
- Declared in `definition/functions.tmdl` (top-level file, not inside a table)

---

## Calculated Tables

Tables can be sourced from DAX expressions using a calculated partition:

```tmdl
table _Measures

	measure 'Total Sales' = SUM(Sales[Amount])
		formatString: $#,##0.00

	column Dummy
		isHidden
		sourceColumn: [Dummy]

	partition _Measures = calculated
		mode: import
		source = ROW("Dummy", BLANK())
```

### Key Rules

- `partition <Name> = calculated` w/ `source = <DAX>`
- Calculated partitions use `mode: import`
- For measures-only tables (`ROW("Dummy", BLANK())`) + computed date tables

---

## Date/Calendar Table

- Prefer existing source date table over auto-generated
- **Contiguous date range**, no gaps
- `dataCategory: Time` on date table
- `sortByColumn` for month name columns (by month number)
- Proper calendar table exists → disable auto-date tables
- DAX calculated date table only if no source table

---

## Parameters

Named expressions for connection params (Server, Database):

```tmdl
expression Server = "myserver.database.windows.net" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]

expression Database = "MyDatabase" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]
```

Ref in partition M via `#"Server"` + `#"Database"`.

---

## Annotations

Key-value metadata on tables, columns, measures, relationships, roles, perspectives.

Auto-generated annotations (read-only, do not author) e.g. `PBI_FormatHint`, `PBI_ResultType`:

```tmdl
table Sales

	column 'Unit Price'
		dataType: decimal
		sourceColumn: UnitPrice

		annotation SummarizationSetBy = Automatic
		annotation PBI_FormatHint = {"currencyCulture":"en-US"}

	partition Sales = m
		mode: import
		source = ...

	annotation PBI_ResultType = Table
```

### Key Rules

- `annotation <Key> = <Value>` indented under annotated object
- Do **not** add `PBI_*` annotations manually; Power BI internal metadata
- Custom annotations OK for documentation/tooling metadata

---

## Calendar Objects

Date intelligence metadata on Date table; declared inside table after hierarchies.

```tmdl
table Date

	calendar 'Gregorian Calendar'

		calendarColumnGroup = year
			primaryColumn: Year

		calendarColumnGroup = month
			primaryColumn: 'Year Month Number'
			associatedColumn: Month

		calendarColumnGroup = date
			primaryColumn: Date
			associatedColumn: Day
```

### Key Rules

- `calendar '<Name>'` declared inside table definition
- `calendarColumnGroup = <granularity>` maps levels (year, quarter, month, week, date, monthOfYear, dayOfWeek)
- `primaryColumn:` = sort/numeric column; `associatedColumn:` = display/text columns
- Optional; enhance time intelligence auto-detection

---

## TMDL Scripts

Produced by TMDL view; normally in semantic model `TMDLScripts` folder.

Always: command at top + ≥ 1 object w/ ≥ 1 indentation level.

```tmdl
<TMDL Command name>
  <TMDL object>
  
  <TMDL object>
```
- TMDL semantics apply to objects within command
- Only one command supported today: `createOrReplace`

`createOrReplace` example:

```tmdl
createOrReplace

    table Product

        measure '# Products' = COUNTROWS('Product')
            formatString: #,##0

        column 'Product Name'
            dataType: string

        ...
```

---

## Task: Setting Descriptions in TMDL Objects

**DO:**
- Format `/// Description` right above each `table`, `column`, `measure` etc. identifier:
    ```tmdl    
    /// Description line 1
    /// Description line 2
    measure 'Measure1' = [DAX Expression]
        formatString: #,##0
    
    /// Description line 1
    column 'Column1'
        formatString: #,##0
        dataType: string
    ```
- Clear explanations of definition + purpose
- Enhance existing descriptions, use as baseline
- Concise, meaningful

**DON'T:**
- `description` prop → use `///` instead
- Change any other prop while inserting descriptions

---

## Task: Creating Measures in TMDL

- Always `formatString` fitting measure type
- Always description per `///` rules above
- No measures for non-aggregatable columns (keys, descriptions) unless they specify `summarizeBy` ≠ `none`
- Multi-line DAX → triple backticks
- DAX after measure name, preceded by `=`
- Single-line DAX → immediately after measure name + `=`
- Measures at top of table, before any column declaration

### Format String Reference

| Type | Format | Output |
|---|---|---|
| Currency | `$#,##0.00` | $1,234.56 |
| Percentage | `0.00%` | 45.67% |
| Integer | `#,##0` | 1,234 |
| Decimal | `#,##0.00` | 1,234.56 |
| Thousands | `#,##0,K` | 1,234K |
| Millions | `#,##0,,M` | 1M |

---

## Task: Setting Descriptions in Power Query / M Code

- Comment above code explaining what it does
- Comment must not start w/ word Step or a number
- Don't copy code into comment
- Comment ≤ 225 characters
- Update step name to explain what code does
- Step name in double quotes, preceded by `#`
- Step name always starts w/ past-tense verb
- Step name: spaces between words
- Step name ≤ 50 characters
