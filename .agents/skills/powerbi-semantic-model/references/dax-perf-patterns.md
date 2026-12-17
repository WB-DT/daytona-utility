# DAX Performance Pattern Catalog

On demand, after [dax-perf-decision-guide.md](./dax-perf-decision-guide.md) flags candidate patterns. Candidates ≠ guarantees; validate trace/runtime + semantic equivalence before keeping.

## Section 3: Tier 1 DAX Optimization Patterns

> **Autonomy: Auto-apply freely. Modify only measure/UDF definitions in DEFINE block. Keep EVALUATE + SUMMARIZECOLUMNS grouping identical.**

> **Candidate optimizations, not guarantees:** each pattern = hypothesis. Cardinality, data layout, relationships, filters, storage mode, engine folding → rewrite may help, do nothing, or hurt. Apply ≥ 1 matching patterns, validate trace/runtime + semantic equivalence after each step, keep iterating (one rewrite can expose next). Keep what helps; revert what doesn't.

> **Prefer SUMMARIZECOLUMNS:** fully supported in measure definitions; old restrictions gone. Use to replace `ADDCOLUMNS`/`SUMMARIZE` (DAX002), pre-materialize context transitions before iterating (DAX006), cache repeated evaluations in one virtual table (DAX003). Prefer over `ADDCOLUMNS(VALUES(...), ...)` unless scenario prevents it.

### DAX001: Use Simple Column Filter Predicates as CALCULATE Arguments

**Identifier:** `FILTER(Table, ...)` as filter arg, or combined predicates. Verify trace; simple cases can fold to `WHERE`.

**Action:** column-scoped filters. Table filters → boolean predicates; split `&&` into separate filter args.

**Anti-pattern — FILTER with table expression uses an iterator:**
```dax
CALCULATE(
    SUM('Sales'[Amount]),
    FILTER('Product', 'Product'[Category] = "Electronics")
)
```

**Preferred — column predicate, no iterator:**
```dax
CALCULATE(
    SUM('Sales'[Amount]),
    KEEPFILTERS( 'Product'[Category] = "Electronics")
)
```

**Anti-pattern — `&&` joins predicates into a single iterator argument:**
```dax
CALCULATETABLE( 'Sales', 'Sales'[Region] = "West" && 'Sales'[Amount] > 1000 )
```

**Preferred — separate predicates for better query plan:**
```dax
CALCULATETABLE( 'Sales', 'Sales'[Region] = "West", 'Sales'[Amount] > 1000 )
```

---

### DAX002: Use SUMMARIZECOLUMNS for Grouped Calculations

**Identifier:** grouped calc via `ADDCOLUMNS`/`SUMMARIZE`. Compare trace vs direct `SUMMARIZECOLUMNS` shape.

**Action:** `SUMMARIZECOLUMNS` for grouping + calc when row shape + filter semantics stay identical.

**Anti-patterns:**
```dax
SUMMARIZE ( 'Sales', 'Sales'[ProductKey], "Total Profit", [Profit] )
ADDCOLUMNS ( SUMMARIZE ( 'Sales', 'Sales'[ProductKey] ), "Total Profit", [Profit] )
ADDCOLUMNS ( 'Sales', "Total Profit", CALCULATE ( [Profit] ) )
ADDCOLUMNS ( VALUES('Sales'[ProductKey]), "Total Profit", [Profit] )
```

**Preferred:**
```dax
SUMMARIZECOLUMNS ( 'Sales'[ProductKey], "Total Profit", [Profit] )
```

---

### DAX003: Cache Repeated Expressions in Variables

**Identifier:** repeated measure/expression refs. Verify via FE time, repeated SE requests, cache matches.

**Action:** cache repeated or row-independent expressions in variables at smallest safe scope.

**Anti-pattern — repeated measure reference:**
```dax
VAR TotalA = [Sales Amount] * 1.1
VAR TotalB = [Sales Amount] * 0.9
VAR TotalC = [Sales Amount] + 1000
```

**Preferred:**
```dax
VAR _SalesAmount = [Sales Amount]
VAR TotalA = _SalesAmount * 1.1
VAR TotalB = _SalesAmount * 0.9
VAR TotalC = _SalesAmount + 1000
```

**Anti-pattern — same measure iterated twice:**
```dax
VAR A = SUMX ( VALUES('Sales'[ProductKey]), [Total Sales] )
VAR B = AVERAGEX ( VALUES('Sales'[ProductKey]), [Total Sales] )
```

**Preferred — materialize once:**
```dax
VAR Base = SUMMARIZECOLUMNS ( 'Sales'[ProductKey], "@TotalSales", [Total Sales] )
VAR A = SUMX ( Base, [@TotalSales] )
VAR B = AVERAGEX ( Base, [@TotalSales] )
```

**Anti-pattern — context-independent expression inside iterator:**
```dax
SUMX( 'Sales', 'Sales'[Quantity] * [Average Price] * 1.1 )
// [Average Price] doesn't change per row
```

**Preferred:**
```dax
VAR _AvgPrice = [Average Price]
RETURN SUMX( 'Sales', 'Sales'[Quantity] * _AvgPrice * 1.1 )
```

---

### DAX004: Remove Redundant Filters

**Identifier:** repeated predicates, duplicate filter tables, redundant key-set filters.

**Action:** one copy per filter. Remove key sets/variables restating active predicate.

**Anti-pattern — same predicate in CALCULATE + FILTER:**
```dax
CALCULATE(
    SUM('Sales'[Amount]),
    'Sales'[Year] = 2023,
    FILTER('Sales', 'Sales'[Year] = 2023)
)
```

**Anti-pattern — redundant filter variable:**
```dax
VAR FilteredValues = CALCULATETABLE ( DISTINCT ( 'Table'[Key1] ), 'Table'[Amount] > 1000 )
VAR Result =
    CALCULATETABLE (
        SUMMARIZECOLUMNS ( 'Table'[Key2], "TotalQty", SUM ( 'Table'[Quantity] ) ),
        'Table'[Amount] > 1000,
        'Table'[Key1] IN FilteredValues  -- redundant: already filtered by Amount > 1000
    )
```

**Preferred — single filter, no duplication:**
```dax
CALCULATE( SUM('Sales'[Amount]), 'Sales'[Year] = 2023 )

VAR Result =
    CALCULATETABLE (
        SUMMARIZECOLUMNS ( 'Table'[Key2], "TotalQty", SUM ( 'Table'[Quantity] ) ),
        'Table'[Amount] > 1000
    )
```

---

### DAX005: Move Complex SUMMARIZE Inputs to CALCULATETABLE

**Identifier:** `SUMMARIZE` starts from filtered/computed table expression.

**Action:** simple grouping; filters → outer `CALCULATETABLE`.

**Anti-pattern:**
```dax
SUMMARIZE(
    CALCULATETABLE('Sales', 'Sales'[Year] = 2023, 'Customer'[Segment] = "Enterprise"),
    'Sales'[CustomerKey],
    "DistinctStores", DISTINCTCOUNT('Sales'[StoreKey])
)
```

**Preferred:**
```dax
CALCULATETABLE(
    SUMMARIZECOLUMNS(
        'Sales'[CustomerKey],
        "DistinctStores", DISTINCTCOUNT('Sales'[StoreKey])
    ),
    'Sales'[Year] = 2023,
    'Customer'[Segment] = "Enterprise"
)
```

---

### DAX006: Precompute Iterator Inputs with SUMMARIZECOLUMNS

**Identifier:** iterator over `VALUES(...)` w/ `CALCULATE` or measure eval per row.

**Action:** precompute iterator rows + values w/ `SUMMARIZECOLUMNS`, iterate materialized result.

**Anti-pattern:**
```dax
SUMX(
    VALUES('Product'[Attribute]),
    CALCULATE(SUM('Sales'[Amount]))
)
```

**Preferred:**
```dax
SUMX(
    SUMMARIZECOLUMNS(
        'Product'[Attribute],
        "@Amount", SUM('Sales'[Amount])
    ),
    [@Amount]
)
```

---

### DAX007: Convert Boolean Tests Without IF

**Identifier:** row-by-row `IF`/`SWITCH` boolean conversion. Trace may show `CallbackDataID` when not folding.

**Action:** boolean → 1/0 w/o `IF`; counting rows → predicate + `COUNTROWS`.

**Anti-pattern:**
```dax
SUMX(
    'Products',
    IF([Sales Amount] > 10000000, 1, 0)
)
```

**Preferred:**
```dax
SUMX(
    'Products',
    INT([Sales Amount] > 10000000)
)
```

**Count rows case:** drop iterator + callback via simple predicate.
```dax
-- Anti-pattern: iterator + conditional = callback
SUMX( 'Sales', IF('Sales'[Amount] > 1000, 1, 0) )

-- Preferred: native SE aggregation, no iterator, no callback
CALCULATE( COUNTROWS('Sales'), 'Sales'[Amount] > 1000 )
```

---

### DAX008: Context Transition in Iterator

**Identifier:** measure ref or `CALCULATE` inside iterator. Verify via FE time or repeated short SE events.

**Action:** reduce/remove iterator context transitions:

1. **Remove it completely:**
```dax
// Instead of: SUMX( 'Sales', [Sales Amount] )
// Use: SUMX( 'Sales', 'Sales'[Unit Price] * 'Sales'[Quantity] )
```

2. **Iterate over a narrow key table:**
```dax
// Instead of: SUMX( 'Customer', [Total Sales] )
// Use: SUMX( VALUES('Customer'[CustomerKey]), [Total Sales] )
```

3. **Reduce cardinality before iteration:**
```dax
// Instead of: SUMX( 'Customer', [Total Sales] * 'Customer'[DiscountRate] )
// Use only when grouping customers by DiscountRate preserves the result:
SUMX(
    VALUES('Customer'[DiscountRate]),
    [Total Sales] * 'Customer'[DiscountRate]
)
```

---

### DAX009: Externalize SUMMARIZECOLUMNS Filters

**Identifier:** filter args inside `SUMMARIZECOLUMNS`. Verify materialization + result shape.

**Action:** filters → wrapping `CALCULATETABLE`.

**Anti-pattern:**
```dax
SUMMARIZECOLUMNS (
    'Table'[Column],
    TREATAS ( { "Value" }, 'Table'[FilterColumn] ),
    "@Calculation", [Measure]
)
```

**Preferred:**
```dax
CALCULATETABLE (
    SUMMARIZECOLUMNS (
        'Table'[Column],
        "@Calculation", [Measure]
    ),
    'Table'[FilterColumn] = "Value"
)
```

---

### DAX010: Push Table Filters with CALCULATETABLE

**Identifier:** standalone `FILTER(...)` table where filter context could apply directly. Simple cases can fold to `WHERE`.

**Action:** `CALCULATETABLE` → filter applies before table consumed.

**Anti-pattern:**
```dax
FILTER( 'Sales', 'Sales'[Year] = 2023 )
```

**Preferred:**
```dax
CALCULATETABLE( 'Sales', 'Sales'[Year] = 2023 )
```

---

### DAX011: Test DISTINCTCOUNT Alternatives

**Identifier:** `DISTINCTCOUNT`; trace cue `DCOUNT`, esp. when cells have different filter sets.

**Action:** benchmark `DISTINCTCOUNT` vs `SUMX(DISTINCT(), 1)`; keep only if equivalent + faster for target visual.

**Storage Engine Bound:**
```dax
DISTINCTCOUNT('Sales'[CustomerKey])
```

**Formula Engine Bound (sometimes faster):**
```dax
SUMX(DISTINCT('Sales'[CustomerKey]), 1)
```

---

### DAX012: Preserve Filters Deliberately

**Identifier:** `ALLEXCEPT` or `REMOVEFILTERS/ALL + VALUES` preserving filters. Validate across report groupings.

**Action:** pick preservation form matching how retained value is filtered.

**`ALLEXCEPT` only when preserved column already directly filtered:**
```dax
CALCULATE( [Total Sales], ALLEXCEPT('Sales', 'Sales'[Region]) )
```

**Keep `ALL/REMOVEFILTERS + VALUES` when preserved value may be cross-filtered by another column:**
```dax
CALCULATE( [Total Sales], REMOVEFILTERS('Sales'), VALUES('Sales'[Region]) )
```

---

### DAX013: Keep Branch Measures SE-Friendly

**Identifier:** `SWITCH`/`IF` picks between measure branches. Verify FE time + unused branch work in trace/query plan.

**Action checklist:**
- Read selector column directly filtered by slicer/query; avoid hidden sort keys unless directly filtered.
- SE-native branches: one simple aggregation or one fact iterator w/ row-level arithmetic, not multiple separate aggregations.
- One numeric type across branches; cast mixed explicitly.
- Avoid iterator context transition; lift row-independent measures into variables.

Disconnected parameter tables → prefer field parameters or aligning selector/filter column before model metadata changes.

---

### DAX014: Use COUNTROWS for Recognized Keys

**Identifier:** `DISTINCTCOUNT` over recognized unique key. Trace may compile to `COUNT`; verify before rewriting.

**Action:** `COUNTROWS` only when counted column = recognized unique key.

- Safe: table key, or one-side key of regular active relationship.
- Test first: inactive relationships, `USERELATIONSHIP`, unmarked keys.
- Non-key/high-cardinality bottleneck → see DAX011.

---

### DAX015: Iterate at the Required Grain

**Identifier:** iterator scans more rows than repeated measure/context-transition dependency needs. Not for simple SE-native column sums.

**Action:** iterate lowest distinct grain only when it removes repeated measure/context-transition work.

**Anti-pattern:**
```dax
-- 100K customers but only 5 distinct DiscountRate values → 100K context transitions
SUMX( 'Customer', CALCULATE(SUM('Sales'[Amount])) * 'Customer'[DiscountRate] )
```

**Preferred:**
```dax
-- 5 iterations instead of 100K
SUMX( VALUES('Customer'[DiscountRate]), CALCULATE(SUM('Sales'[Amount])) * 'Customer'[DiscountRate] )
```

---

### DAX016: Test Relationship Overrides Locally

**Identifier:** bidirectional/M2M filter path, or `TREATAS`/`CROSSFILTER` override. Verify joins in xmSQL.

**Action:** test alternate filter propagation in measure w/ `TREATAS`/`CROSSFILTER` before changing model.

**Example — replace bidirectional bridge with explicit filter:**
```dax
CALCULATE(
    SUM('Sales'[Amount]),
    CROSSFILTER('Customer'[CustomerKey], 'CustomerBridge'[CustomerKey], NONE),
    TREATAS(VALUES('CustomerBridge'[CustomerKey]), 'Customer'[CustomerKey])
)
```

---

### DAX017: Align Scan Shape with Boolean Multipliers

**Identifier:** sibling measures differ only by per-measure filters on same fact. Trace may show near-identical SE scans differing only in `WHERE` values.

**Action:** per-measure filter → boolean multiplier so competing SE scans share shape; verify fusion in trace.

```dax
-- Anti-pattern: separate SE query per measure
CALCULATE( SUM('Sales'[Amount]), 'Product'[Category] = "Bikes" )
CALCULATE( SUM('Sales'[Amount]), 'Date'[Date] = _dateAnchor )
CALCULATE( MAX('Sales'[DateKey]),  'Sales'[Metric] <> 0 )

-- Fix: boolean multiplier — structurally similar SE queries can fuse; verify in trace
SUMX( KEEPFILTERS(ALL('Product'[Category])), CALCULATE(SUM('Sales'[Amount])) * ('Product'[Category] = "Bikes") )
SUMX( KEEPFILTERS(ALL('Date'[Date])),        CALCULATE(SUM('Sales'[Amount])) * ('Date'[Date] = _dateAnchor) )
MAXX( ALL('Date'[Date]),                     CALCULATE(MAX('Sales'[DateKey])) * INT(NOT ISBLANK(CALCULATE(SUM('Sales'[Metric])))) )
```

- `KEEPFILTERS` preserves external context; column in groupby → detail cells iterate 1 row.
- Best for additive (`SUM`-style) aggregations.
- Validate `MIN`/`MAX`/`AVERAGE`: injected 0 values can corrupt result.
- BLANK caveat: returns 0 not BLANK when no data; wrap if downstream `ISBLANK()` checks matter.

---

### DAX018: Keep Iterator Division SE-Native

**Identifier:** `DIVIDE()` inside iterator. Trace may show `CallbackDataID` when not folding.

**Action:** `/` only when denominator known non-zero; else pre-filter zero denominators first.

**Anti-pattern:**
```dax
SUMX('Fact', 'Fact'[BaseAmount] * DIVIDE(RELATED('Items'[Discount]), RELATED('Items'[LocationAdjustment])))
```

**Preferred:**
```dax
SUMX('Fact', 'Fact'[BaseAmount] * (RELATED('Items'[Discount]) / RELATED('Items'[LocationAdjustment])))
```

---

### DAX019: Move Time Windows Outside Sibling Measures

**Identifier:** sibling measures each apply time-window filters. Verify whether trace shows separate SE scans.

**Action:** base measures time-window free; apply TI once in outer `CALCULATE`.

> **Custom time predicates:** `CALCULATE(expr, Column = _var)` doesn't match this rule; see **DAX017**.

**Anti-pattern — each measure applies TI independently (no fusion):**
```dax
MEASURE 'Sales'[Revenue YTD] = CALCULATE ( [Revenue], DATESYTD('Date'[Date]) )
MEASURE 'Sales'[Cost YTD]    = CALCULATE ( [Cost],   DATESYTD('Date'[Date]) )
MEASURE 'Sales'[Margin YTD] =
    [Revenue YTD] - [Cost YTD]
```

**Preferred — base measures fuse, TI applied once:**
```dax
MEASURE 'Sales'[Margin YTD] =
    CALCULATE ( [Revenue] - [Cost], DATESYTD ( 'Date'[Date] ) )
```

---

### DAX020: Keep Slice Measures Fusion-Friendly

**Identifier:** slice measures differ only by simple filters or dynamic values. Verify whether trace fuses or separates scans.

**Action:** slice measures simple + literal; lift TI/dynamic filters to combining measure.

**Anti-pattern — TI inside each slice measure (no fusion):**
```dax
MEASURE 'Sales'[Bikes YTD]       = CALCULATE ( SUM('Sales'[Amount]), 'Product'[Category] = "Bikes",       DATESYTD('Date'[Date]) )
MEASURE 'Sales'[Accessories YTD] = CALCULATE ( SUM('Sales'[Amount]), 'Product'[Category] = "Accessories", DATESYTD('Date'[Date]) )
```

**Preferred — slice measures fuse, TI applied once:**
```dax
MEASURE 'Sales'[Bikes]       = CALCULATE ( SUM('Sales'[Amount]), 'Product'[Category] = "Bikes" )
MEASURE 'Sales'[Accessories] = CALCULATE ( SUM('Sales'[Amount]), 'Product'[Category] = "Accessories" )
MEASURE 'Sales'[Combined YTD] = CALCULATE ( [Bikes] + [Accessories], DATESYTD('Date'[Date]) )
```

- Variable-driven slicers: base measures filter-free; dynamic predicate on outer measure.
- Sliced column not in groupby → see DAX017.

---

### DAX021: Join Precomputed Key Sets in FE

**Identifier:** computed key set re-filters same fact via `TREATAS`/`IN`. Trace cue: large `IN`/`INB`; `ININDEX` or compound tuples may appear.

**Action:** precompute both aggregations at shared key grain, join in FE.

- Avoid pushing computed key sets back to fact scan w/ `TREATAS`/`IN`.
- Both sides must keep shared lineage column for `NATURALINNERJOIN`.

**Anti-pattern — TREATAS pushes key set back to SE, compounded by outer groupby:**
```dax
VAR _FilteredAgg =
    CALCULATETABLE (
        ADDCOLUMNS ( VALUES ( 'Fact'[Key] ), "@Agg1", [Measure] ),
        'Dim'[Filter] = "X"
    )
VAR _Qualifying = FILTER ( _FilteredAgg, [@Agg1] > 1000000 )
VAR _Result =
    CALCULATE (
        [Measure],
        TREATAS ( SELECTCOLUMNS ( _Qualifying, "K", 'Fact'[Key] ), 'Fact'[Key] )
    )
```

**Preferred — both aggregations pre-computed, joined in FE:**
```dax
VAR _FilteredAgg =
    CALCULATETABLE (
        ADDCOLUMNS ( VALUES ( 'Fact'[Key] ), "@Agg1", [Measure] ),
        'Dim'[Filter] = "X"
    )
VAR _Qualifying = FILTER ( _FilteredAgg, [@Agg1] > 1000000 )
VAR _UnfilteredAgg =
    ADDCOLUMNS ( VALUES ( 'Fact'[Key] ), "@Agg2", [Measure] )
VAR _Joined = NATURALINNERJOIN ( _Qualifying, _UnfilteredAgg )
VAR _Result = SUMX ( _Joined, [@Agg2] )
```

> **Goal:** replace final key-set fact scan w/ precomputed tables + FE join. Keep only if trace/runtime improves.

---

## Section 4: Tier 2 Query Structure Patterns

> **STOP — Requires user approval before applying any change. Explain impact on query output and wait for explicit confirmation.**

> **Scope: Desktop-Achievable Changes Only**
>
> Every Tier 2 recommendation must map to action report author can do in Power BI Desktop UI. Agent optimizes *generated* DAX query; user implements via Desktop interface, not by editing DAX in query pane. Valid changes, e.g.:
> - **Changing the axis/groupby field** (e.g., swap `Calendar Date` for `Calendar Month` on visual axis)
> - **Removing or adding visual-level filters** (e.g., drop unneeded slicer selection)
> - **Changing filter values** (e.g., narrow date range filter)
> - **Removing measure value filters** (e.g., remove "Top N" or "> threshold" filter from visual)
> - **Changing aggregation type** on column (e.g., Sum → Average)

### QRY001: Remove Unneeded Filters

Each filter → `WHERE` clause in xmSQL, may force extra SE join. Users often apply slicer/visual filters irrelevant to optimized calc.

**Detection:** `WHERE` on columns unused in measure logic, or filter variables restricting to single value (e.g., `Currency[Code] = "USD"` in USD-only model).

**Fix:** remove filters one at a time + re-run; result unchanged → filter unneeded. Filters needed across all visuals → push to data source (model-level, see [Section 5](#section-5-tier-3-model-optimization-patterns)).

```dax
-- Before: filter on Currency adds an SE join for no benefit
SUMMARIZECOLUMNS (
    'Product'[Category],
    KEEPFILTERS ( TREATAS ( {"USD"}, 'Currency'[Code] ) ),
    "Revenue", [Total Revenue]
)

-- After: filter removed, same result, one fewer SE join
SUMMARIZECOLUMNS ( 'Product'[Category], "Revenue", [Total Revenue] )
```

---

### QRY002: Eliminate Report Measure Filters (__ValueFilterDM)

Visual filtering on measure value (e.g., "Revenue > 1M") → Power BI generates `__ValueFilterDM` variable; may evaluate measure twice (filter check + display).

**Detection:** `__ValueFilterDM` in generated query.

**Fix:** threshold into measure → return BLANK below cutoff. SUMMARIZECOLUMNS auto-drops blank rows → same visual result, one pass:
```dax
MEASURE 'Sales'[Total Revenue Filtered] =
    VAR __Rev = [Total Revenue]
    RETURN IF ( __Rev > 1000000, __Rev )
```

---

### QRY003: Reduce Query Grain

Grouping by high-cardinality column (e.g., `Calendar[Date]` → 365 rows) when user needs monthly (12 rows) → SE row count ~30×.

**Detection:** groupby on date/high-cardinality column → far more rows than visual needs.

**Option A — coarser groupby:**
```dax
-- Daily → monthly
SUMMARIZECOLUMNS ( 'Calendar'[YearMonth], "Revenue", [Total Revenue] )
```

**Option B — period-end axis + measure pin** (period-end snapshot instead of full-period aggregate):

Req period-end column in date table (e.g., `Calendar[MonthEndDate]`). User switches visual axis to it, then measure pinned to that date:
```dax
-- User changes axis from Calendar[Date] to Calendar[MonthEndDate]
-- Measure pins CALCULATE to the period-end date to return that day's value only
MEASURE 'Sales'[Active Customers] =
    CALCULATE (
        DISTINCTCOUNT ( 'Sales'[CustomerID] ),
        'Calendar'[Date] = MAX ( 'Calendar'[MonthEndDate] )
    )
```
> Without pin, grouping by `MonthEndDate` aggregates all days in month, not single-day value.

**Option C — return BLANK for non-boundary dates** (all dates stay in groupby; compute only end-of-month):
```dax
MEASURE 'Sales'[Revenue EOM] =
    IF ( MAX('Calendar'[Date]) = EOMONTH(MAX('Calendar'[Date]), 0), [Total Revenue] )
```

**Option D — daily additive measure approximated at coarser grain** (monthly total ÷ days in month):
```dax
MEASURE 'Sales'[Daily Avg Revenue] =
    DIVIDE (
        [Total Revenue],
        DAY ( EOMONTH ( MAX('Calendar'[Date]), 0 ) )
    )
```

---

### QRY004: Remove BLANK Suppression (Changes Result Shape)

`+ 0`, `IF(ISBLANK([M]), 0, [M])`, `COALESCE(..., 0)` force SUMMARIZECOLUMNS to evaluate every groupby combo, incl. no-data rows → inflated result set.

**Detection:** `+ 0`, `IF(ISBLANK(...))`, or `COALESCE(..., 0)` appended to measures.

**Anti-pattern:**
```dax
MEASURE 'Sales'[Revenue] = SUM ( 'Sales'[SalesAmount] ) + 0
```

**Preferred:**
```dax
MEASURE 'Sales'[Revenue] = SUM ( 'Sales'[SalesAmount] )
```

**If zeros are required selectively**, add 0 conditionally where sensible:
```dax
MEASURE 'Sales'[Revenue] =
    VAR _ForceZero = NOT ISEMPTY ( 'Sales' )
    RETURN [Sales Amount] + IF ( _ForceZero, 0 )
```


## Section 5: Tier 3 Model Optimization Patterns

> **STOP — Requires user approval before applying any change. Warn model changes can break downstream reports. Suggest working on model copy. Apply via whatever semantic-model authoring path already in use; upstream source changes (Lakehouse, Warehouse, Power Query) must be coordinated w/ user's data engineering or pipeline workflow.**

### General Data Layout Best Practices

Source-level perf (before DAX, before SE). Apply after exhausting DAX + query structure optimizations; needs ETL/pipeline changes. Applies to Import + Direct Lake.

1. **Remove unused columns and filter rows at the source.**
2. **Drop all-null/all-zero fact rows** never contributing to results.
3. **Move low-cardinality string attributes off the fact table** → dimensions w/ integer keys.
4. **Partition on high-filter columns** (DateKey, TenantKey) → engine skips whole files. **Z-order clustering** when partitioning → too many small files.
5. **Presort on the most filtered/grouped column first** (e.g., DateKey, then ProductKey). RLE compression improves greatly when values cluster into longer runs per segment.
6. **Use optimal data types.** See MDL003.

---

### MDL001: Many-to-Many Relationship Optimization

Bridge tables → expanded tables materialized every query. Right layout depends on filter paths, bridge cardinality, RLS. Test each option. Scenario: `User` (security), `Customer` (dimension), `UserCustomer` (bridge), `Fact`.

**A — Canonical (bidir bridge):** `User 1──* UserCustomer *──bidir──1 Customer 1──* Fact`
Customer filters Fact directly; bridge traversed only for User. Best when User rarely sliced alongside Customer. Both filtering together → bidir high FE cost.

**B — M2M bridge to fact (no bidir):**
```
User 1──* UserCustomer *──1 Customer
                │
                *──M2M──* Fact
```
Both dims always filter via bridge M2M. Best when consistent query times > peak Customer-only perf.

**C — Optimized hybrid:** `User 1──* UserCustomer *──M2M──* Fact *──1 Customer`
Customer filters Fact directly; User via bridge M2M. No bidir. Best general-purpose layout. Need Customer↔UserCustomer cross-queries → inactive relationship + `USERELATIONSHIP`.

**D — Pre-computed combination key:** `User 1──* UserCombinations *──M2M──* Fact *──1 Customer`
ETL assigns surrogate key per unique set of customers user can access; identical access → shared key. Best when bridge very large or many users share access patterns.

---

### MDL002: Star Schema Conformance

Snowflake → multiple SE joins per query. Flatten dimension chains into one wide dimension → less join depth, better fusion.

`Sales ──* Product ──* Subcategory ──* Category` → `Sales ──* Product [ProductKey, ProductName, Subcategory, Category]`

---

### MDL003: Column Cardinality and Data Type Optimization

High-cardinality columns inflate dictionary size + segment memory.

- **Integer keys over string keys:** `"PROD-001234"` → integer surrogates.
- **Reduce timestamp precision:** `DateTime` → `Date` when queries group only by date.
- **Bin continuous values:** 50K distinct decimals → binned ranges if measure logic allows.
- **Split high-cardinality columns:** `FullAddress` (100K distinct) → `City`, `State`, `Zip`.

---

### MDL004: Aggregation Table Strategies

Pre-summarized Import tables intercept SE queries before large DQ facts. Aggregate Awareness redirects automatically; no DAX changes.

**Setup:** `GROUP BY [FKs], SUM([Metrics])` → load as Import → connect to same dimensions → map in Manage Aggregations as `SUM OF [FactTable[Column]]`. Fact tables must be DQ.

**Filtered Aggs (hot/cold split):** Import only recent data (e.g., last 3 months). 95%+ queries served from Import.

---

### MDL005: Pre-Compute Period Comparison Columns

Period-over-period (YoY, MoM) = two SE scans. Prior-period values as physical fact columns → one scan.

**Before (two scans):**
```dax
YoY = SUM ( 'Fact'[Sales] ) - CALCULATE ( SUM ( 'Fact'[Sales] ), SAMEPERIODLASTYEAR ( 'Date'[Date] ) )
```
**After (one scan):**
```dax
YoY = SUM ( 'Fact'[Sales] ) - SUM ( 'Fact'[SalesLY] )
```

Wider fact table, but TI scan gone. Best for fixed period comparisons on large DQ tables.

---

### MDL006: Row-Based Time Intelligence Table

DAX TI functions break vertical fusion: each period measure → own SE query. Row-based TI table pre-materializes all periods as rows → all period measures fuse into one SE scan.

**Table:** `Period` (slicer label), `Date` (actual dates → relationship to fact), `AxisDate` (x-axis anchor). Relate via M2M to Fact or BiDir through Calendar.

---

### MDL007: Eliminate Referential Integrity Violations

Fact FKs w/o matching dimension row block inner-join rewriting for SWITCH/multi-measure patterns.

**Detection:**
```dax
SELECT [Dimension_Name], [RIVIOLATION_COUNT]
FROM $SYSTEM.DISCOVER_STORAGE_TABLES
WHERE [RIVIOLATION_COUNT] > 0
```

**Fix:** add "Unknown" catch-all dimension row; map missing fact FKs to "Unknown" record.

---

### MDL008: Replace SEARCH/FIND Filters with Pre-Computed Boolean Columns

`SEARCH()`/`FIND()` in filters → row-by-row string scan. Pre-compute as boolean column (cardinality 2, ~1 bit/row) → pure columnar access. Generalizes to any fixed-value logical test: date flags, category indicators, prefix checks.

---

### MDL009: Cardinality Reduction via Historical Value Substitution

Replace old key values beyond retention window w/ single placeholder → collapse cardinality, shrink dictionaries. Works in facts + dimensions.

```sql
CASE WHEN SaleDate >= DATEADD(year, -1, GETDATE()) THEN SalesKey ELSE 'Historical Key' END
```

---

## Section 6: Tier 4 Direct Lake Optimization Patterns

> **STOP — Requires user approval before applying any change. Changes need Spark/ETL jobs or Fabric resource profile config outside semantic model. Coordinate w/ user's data engineering workflow.**

Direct Lake reads OneLake Delta/Parquet, loads columns into VertiPaq on demand. Speed depends on source file layout, memory residency, segment health.

### DL001: V-Ordering Delta Tables for Direct Lake

Import refresh builds optimized VertiPaq storage; Direct Lake depends on Delta/Parquet layout at query time → V-Order read-heavy Power BI tables for better compression + column loading.

Two approaches:
- **Spark:** `spark.conf.set("spark.sql.parquet.vorder.default", "true")`, then `OPTIMIZE` existing Delta tables.
- **Fabric resource profile:** [`readHeavyForPBI` resource profile](https://learn.microsoft.com/en-us/fabric/data-engineering/configure-resource-profile-configurations) → V-Order-oriented write settings for Power BI reads.

---

### DL002: Segment Size and Parallelism

Parquet row groups shape VertiPaq column segment size/count (see SE Parallelism Factor in [Section 1](./dax-perf-decision-guide.md#section-1-how-the-engine-works)).

**Target: 1–16M rows per rowgroup.** Too few → single-threaded scans; too many tiny → merge overhead. Small tables (< 1M rows) rarely matter. Run `OPTIMIZE` regularly → consolidate small files into properly sized rowgroups.
