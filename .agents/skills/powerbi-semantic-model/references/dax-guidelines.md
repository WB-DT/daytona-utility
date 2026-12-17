# DAX Language Guidelines

DAX rules: variables, comments, coding patterns, query syntax.

---

## DAX Coding Best Practices

- Meaningful variable names
- `VAR` to split complex DAX into logical steps; prefix vars w/ `_` to avoid name conflicts
- Default `DIVIDE()` over `/` (div-by-zero → BLANK); inside row iterators prefer `/` only when denominator guaranteed non-zero or rows pre-filtered to exclude zero denominators.
- `KEEPFILTERS()` or direct column predicates as `CALCULATE` filter args, not `FILTER` over entire table
- `TREATAS` over `INTERSECT` for virtual relationships (faster)
- `REMOVEFILTERS()` over `ALL()` when intent = remove filters (clearer, avoids subtle context issues)
- Always reference columns w/ table name: `'Table Name'[Column Name]`
- Always reference measures w/o table name: `[Measure Name]`
- Avoid excessive `CALCULATE` nesting - split into variables (readability + perf)
- Avoid IFERROR inside iterators / scalar-by-scalar contexts (forces callbacks); OK in scalar guards. Prefer DIVIDE, conditional logic, COALESCE for expected errors.
- Never `EVALUATEANDLOG` in production models (debug only)
- Never `1-(x/y)` or `1+(x/y)` syntax - compute full expression w/ `DIVIDE` + `VAR`:
  ```dax
  // Avoid: 1 - SUM('Sales'[Cost]) / SUM('Sales'[Revenue])
  // Use:
  VAR _revenue = SUM('Sales'[Revenue])
  RETURN DIVIDE(_revenue - SUM('Sales'[Cost]), _revenue)
  ```

---

## DAX Query Syntax Rules

### Query Structure

#### DEFINE Block

- DEFINE at start if query has VAR, MEASURE, COLUMN, or TABLE definitions
- Single DEFINE block per query
- Separate definitions w/ new lines (no commas/semicolons)

#### Measure Definitions

- Defining: ALWAYS fully qualify measure name w/ host table
  - e.g. `DEFINE MEASURE 'TableName'[MeasureName] = ...`
  - Host table must exist in model
- Using: name only, no table qualifier
  - e.g. `[MeasureName]` in `CALCULATE([MeasureName], ...)`

#### Ordering Results

- ALWAYS ORDER BY when EVALUATE returns multiple rows
- Do not use ORDERBY function to sort final result

### CALCULATE and CALCULATETABLE Filter Rules

Boolean filters in CALCULATE / CALCULATETABLE:

- Cannot directly use a measure or another CALCULATE
  - Fix: store result in variable, reference variable
- Cannot reference columns from two different tables
- IN operator: table operand must be table variable, not table expression
- Do not assign boolean filter to a VAR

### SUMMARIZECOLUMNS Function

**Purpose**: summary tables w/ groupby columns + measure-like extension columns

**Parameter Order** (all optional; this order if used):

1. Groupby columns (one or many tables)
2. Filters
3. Measures / measure-like calculations

**Key Rules**:

- Default for summary tables w/ measures
- Do not use w/o measure-like extension columns
- Returns only rows where ≥1 measure value not BLANK
- ANY number of measure-like calcs, arbitrary complexity
- DO NOT use boolean filters w/ SUMMARIZECOLUMNS

**When to Use Alternatives**:

- No measures/calculations → SUMMARIZE

### SUMMARIZE Function

**Allowed Pattern**:

```dax
SUMMARIZE(<table expression>, <column1>, ..., <columnN>)
```

**Critical Restrictions**:

- Prefer SUMMARIZECOLUMNS over SUMMARIZE w/ extension columns
  - SUMMARIZECOLUMNS for measure calcs
- Only for distinct column combinations
- `VALUES('Table'[Column])` = shortcut for `SUMMARIZE('Table', 'Table'[Column])`
- Column from table variable: `SUMMARIZE(_TableVar, [Column])`
  - `_TableVar[Column]` is invalid syntax

### GROUPBY Function

**Purpose**: simple aggregations on table-valued variables at grouped level

**Key Rules**:

- Only w/ table-valued variable as first arg
- CURRENTGROUP valid ONLY within GROUPBY; never elsewhere

### SELECTCOLUMNS Function

**Purpose**: project columns, keep duplicates or rename

**Key Rules**:

- Keeps duplicate rows (unlike SUMMARIZE)
- Rename columns for clarity
- After rename, later expressions (TOPN, ORDER BY) must use NEW names
- Include all columns needed later (ORDER BY, FILTER, etc.)

### Set Functions

INTERSECT, UNION, EXCEPT:

- Both inputs must have identical column count

### Time Intelligence Functions

**DATESINPERIOD Rolling Windows**:

- Negative offset must exactly match required period count (avoids off-by-one)
- e.g. 12-month window: -12 (not -11); 3-month: -3 (not -2)

**Maintaining Clear Date Context**:

- Always set valid date context for time intelligence
- How: groupby columns from date table, OR filters on date columns
- No date context → functions cannot determine "current date"
- ROW function + time intelligence → supply external filters via CALCULATETABLE

---

## DAX Query Examples

### Example: Time Intelligence with Rolling Averages

```dax
// Year-to-date total sales and 14-day moving average of sales for red products.
EVALUATE
  CALCULATETABLE(
    ROW(
      "Total Sales Amount YTD", TOTALYTD([Total Amount], 'Calendar'[Date]),
      "Total Sales Amount 14-Day MA", AVERAGEX(DATESINPERIOD('Calendar'[Date], MAX('Calendar'[Date]), -14, DAY), [Total Amount])
    ),
    'Product'[Color] == "Red",
    TREATAS({ MAX('Sales'[OrderDate]) }, 'Calendar'[Date])
  )
```

### Example: Filtering with Measures Using Variables

Red or black products w/ total sales > $1 million:

```dax
DEFINE
  VAR _Filter = TREATAS(
    { "Red", "Black" },
    'Product'[Color]
  )
  VAR _SummaryTable = SUMMARIZECOLUMNS(
    'Product'[Name],
    _Filter,
    "Total Sales", [Total Amount]
  )
EVALUATE
  SELECTCOLUMNS(
    FILTER( _SummaryTable, [Total Sales] > 1000000 ),
    'Product'[Name]
  )
  ORDER BY 'Product'[Name] ASC
```

### Example: Using Variables to Store Measure Results

Products w/ list price above median:

```dax
DEFINE
  VAR _MedianListPrice = [Median List Price]
EVALUATE
  CALCULATETABLE(
    VALUES('Product'[Name]),
    'Product'[List Price] > _MedianListPrice
  )
  ORDER BY 'Product'[Name] ASC
```

### Example: Using Table Variables as Filters

Highest-demand product since 2020 + its sale dates:

```dax
DEFINE
  VAR _Filter = FILTER( ALL('Calendar'[Year]), 'Calendar'[Year] >= 2020 )
  VAR _TopProduct = TOPN(
    1,
    SUMMARIZECOLUMNS( 'Product'[ProductKey], _Filter, "Total Quantity", [Total Quantity] ),
    [Total Quantity], DESC
  )
EVALUATE
  SELECTCOLUMNS(
    CALCULATETABLE( 'Sales', _TopProduct ),
    "Product Name", RELATED('Product'[Name]),
    'Sales'[OrderDate]
  )
  ORDER BY [Product Name] ASC, 'Sales'[OrderDate] ASC
```

### Example: Multi-Level Aggregation with GROUPBY

Avg/min/max monthly sales quantity by year:

```dax
DEFINE
  VAR _SummaryTable = SUMMARIZECOLUMNS(
    'Calendar'[Year],
    'Calendar'[Month],
    'Calendar'[MonthNumberOfYear],
    "Monthly Quantity", [Total Quantity]
  )
EVALUATE
  GROUPBY(
    _SummaryTable,
    'Calendar'[Year],
    "Avg Monthly Quantity", AVERAGEX(CURRENTGROUP(), [Monthly Quantity]),
    "Min Monthly Quantity", MINX(CURRENTGROUP(), [Monthly Quantity]),
    "Max Monthly Quantity", MAXX(CURRENTGROUP(), [Monthly Quantity])
  )
  ORDER BY 'Calendar'[Year] ASC
```

---

## DAX User-Defined Functions (UDFs)

Reusable named functions in model. Use when refactoring repeated DAX patterns into one function.

### Syntax

```yaml
FunctionName: MyFunction
FunctionDefinition: |-
  (param1 [: Type [Scalar Subtype] [Val|Expr]],
   param2 [: Type [Scalar Subtype] [Val|Expr]]
  ) =>
      <Function body>
```

### Type System

**Parameter types:**

- `AnyVal` - scalar or table (default if omitted)
- `Scalar` - single value
- `Table` - DAX table expression
- `AnyRef` - direct ref to model object (column, table, measure), no pre-evaluation. Use when passing refs to e.g. `CALCULATE`, `TREATAS`, `SAMEPERIODLASTYEAR`. Allowed forms: `'Table'[Column]`, `'Table'`, `[Measure]`, `MyCalendar`.
- `MeasureRef` - measure ref
- `ColumnRef` - column ref
- `TableRef` - table ref
- `CalendarRef` - calendar ref

**Scalar subtypes** (optional): `Int64`, `Decimal`, `Double`, `String`, `DateTime`, `Boolean`, `Numeric`, `Variant`.
`BLANK()` valid for any subtype.

**Parameter modes:**

- `Val` (default) - arg evaluated at call site, value substituted in body.
- `Expr` - raw expression substituted, re-evaluated in inner contexts (e.g. inside `CALCULATE`, `FILTER`, iterators). Use when expression must respond to context transitions inside function.

### Examples

**Scalar with subtype** - circle area:

```yaml
FunctionName: CircleArea
FunctionDefinition: |-
    (radius : Scalar Numeric) =>
        PI() * radius * radius
```

**AnyRef** - statistical mode of a column:

```yaml
FunctionName: Mode
FunctionDefinition: |-
    (col : ColumnRef) =>
        SUMMARIZE(
            TOPN(1,
                ADDCOLUMNS(VALUES(col), "Freq", CALCULATE(COUNTROWS(TABLEOF(col)))),
                [Freq], DESC),
            col
        )
```

Usage: `Mode('Sales'[ProductKey])`

**Expr mode** - any scalar in prior year:

```yaml
FunctionName: PriorYearValue
FunctionDefinition: |-
    (expression : Scalar Numeric Expr,
     dateColumn : ColumnRef
    ) =>
        CALCULATE(expression, SAMEPERIODLASTYEAR(dateColumn))
```

Usage: `PriorYearValue([Total Amount], 'Calendar'[Date])`. `Expr` → `[Total Amount]` evaluated under prior-year filter.

**Table-returning UDF** - top 3 products by sales:

```yaml
FunctionName: Top3ProductsBySales
FunctionDefinition: |-
    () =>
        TOPN(3, VALUES('Product'[ProductKey]), [Sales], DESC)
```

Usage: `CALCULATE([Total Amount], Top3ProductsBySales())`.

### Best Practices

- Specify param type (+ subtype where useful) for clarity + validation.
- `Expr` only when expression must re-evaluate in inner context; else default `Val`.
- One purpose per UDF; `VAR` in body for complex logic.
- Handle `BLANK()` + empty tables in body.
