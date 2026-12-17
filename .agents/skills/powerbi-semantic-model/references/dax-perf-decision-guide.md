# DAX Performance Decision Guide

Phases, engine internals, trace diagnostics, routing into pattern catalog.

## Reading Guide

### Must Read — Every Optimization

Read fully before any session:

- **[Optimization Framework](#optimization-framework)** — tiers, autonomy, tool reqs
- **[Phase 1](#phase-1-establish-baseline)** — measure resolution, model context, run protocol
- **[Phase 2](#phase-2-optimization-iterations)** — apply, test, compare, iterate
- **[§1 Engine](#section-1-how-the-engine-works)** — FE/SE, xmSQL, segments, fusion
- **[§2 Traces](#section-2-reading-and-diagnosing-traces)** — metrics, event waterfall, signals

### Consult When Needed

Only when Decision Guide routes there or Tier 1 exhausted:

- **[§3 Tier 1 — DAX](./dax-perf-patterns.md#section-3-tier-1-dax-optimization-patterns)** — DAX001–DAX021 — routed candidates first
- **[§4 Tier 2 — Query](./dax-perf-patterns.md#section-4-tier-2-query-structure-patterns)** — QRY001–QRY004 — user approval req
- **[§5 Tier 3 — Model](./dax-perf-patterns.md#section-5-tier-3-model-optimization-patterns)** — MDL001–MDL009 — high caution, user approval, suggest model copy
- **[§6 Tier 4 — Direct Lake](./dax-perf-patterns.md#section-6-tier-4-direct-lake-optimization-patterns)** — DL001–DL002 — high caution, user approval, needs ETL/pipeline changes

---

## Decision Guide

Router into §3. Route by trace evidence; w/o trace, by DAX shape = hypothesis until execution confirms. Load routed candidates first; rest of §3 only if no match or routed exhausted. §4–6 signals = escalation triggers only.

### Section 3 — Where to Start (read all of §3)

| Trace shows | Or DAX shape | Start With |
|-----------------------|-------------------|------------|
| `CallbackDataID` / callback-like FE row work | `IF`/`SWITCH` or `DIVIDE()` in row iterators; per-row context transition in iterators; `ADDCOLUMNS`/`SUMMARIZE` extensions | [DAX002](./dax-perf-patterns.md#dax002-use-summarizecolumns-for-grouped-calculations), [DAX007](./dax-perf-patterns.md#dax007-convert-boolean-tests-without-if), [DAX008](./dax-perf-patterns.md#dax008-context-transition-in-iterator), [DAX018](./dax-perf-patterns.md#dax018-keep-iterator-division-se-native) |
| High FE, many short SE events, or repeated cache hits | repeated measure/expression refs; `SUMX(VALUES(col), CALCULATE(...))`; high-cardinality iterator w/ low-cardinality dependency | [DAX003](./dax-perf-patterns.md#dax003-cache-repeated-expressions-in-variables), [DAX006](./dax-perf-patterns.md#dax006-precompute-iterator-inputs-with-summarizecolumns), [DAX015](./dax-perf-patterns.md#dax015-iterate-at-the-required-grain) |
| SE rows ≫ result rows, or FE filters broad SE result | `FILTER(Table, ...)` as filter arg; combined predicates; complex `SUMMARIZE` source; filters inside `SUMMARIZECOLUMNS` | [DAX001](./dax-perf-patterns.md#dax001-use-simple-column-filter-predicates-as-calculate-arguments), [DAX005](./dax-perf-patterns.md#dax005-move-complex-summarize-inputs-to-calculatetable), [DAX009](./dax-perf-patterns.md#dax009-externalize-summarizecolumns-filters), [DAX010](./dax-perf-patterns.md#dax010-push-table-filters-with-calculatetable) |
| Multiple SE scans, same fact, similar joins | sibling time-window measures; slice measures; `SWITCH`/`IF` branches picking measures | [DAX019](./dax-perf-patterns.md#dax019-move-time-windows-outside-sibling-measures), [DAX020](./dax-perf-patterns.md#dax020-keep-slice-measures-fusion-friendly), [DAX013](./dax-perf-patterns.md#dax013-keep-branch-measures-se-friendly) |
| Near-identical SE scans differ only by filter value | sibling measures differ only by per-measure filters on same fact | [DAX017](./dax-perf-patterns.md#dax017-align-scan-shape-with-boolean-multipliers) |
| Large `IN`/`INB`, `ININDEX`, or compound tuple predicates | `TREATAS`/`IN` re-filters same fact w/ computed keys | [DAX021](./dax-perf-patterns.md#dax021-join-precomputed-key-sets-in-fe) |
| `DCOUNT` in xmSQL | `DISTINCTCOUNT`, incl. over known unique key | [DAX011](./dax-perf-patterns.md#dax011-test-distinctcount-alternatives), [DAX014](./dax-perf-patterns.md#dax014-use-countrows-for-recognized-keys) |
| Result changes w/ grouping/filter context, or repeated predicates | `ALLEXCEPT`; `ALL/REMOVEFILTERS + VALUES`; duplicate predicates; redundant key-set filters | [DAX012](./dax-perf-patterns.md#dax012-preserve-filters-deliberately), [DAX004](./dax-perf-patterns.md#dax004-remove-redundant-filters) |
| Unexpected joins or expanded bridge/M2M paths | bidirectional/M2M relationship in filter path; `TREATAS`/`CROSSFILTER` in measure | [DAX016](./dax-perf-patterns.md#dax016-test-relationship-overrides-locally) |

> No match → read all of §3 (DAX001–DAX021 = full range).

### Sections 4–6 — Escalation Triggers

Only if signal present. All need user approval before applying.

| Signal | Escalate To |
|--------|-------------|
| `__ValueFilterDM` in generated query | §4 → [QRY002](./dax-perf-patterns.md#qry002-eliminate-report-measure-filters-__valuefilterdm) |
| High-cardinality groupby column (e.g., `Calendar[Date]`) | §4 → [QRY003](./dax-perf-patterns.md#qry003-reduce-query-grain) |
| Tier 1 exhausted; output change acceptable | §4 → [QRY001](./dax-perf-patterns.md#qry001-remove-unneeded-filters)–[QRY004](./dax-perf-patterns.md#qry004-remove-blank-suppression-changes-result-shape) |
| Few SE queries, low parallelism, clean xmSQL, high SE duration | §5/§6 → [data layout](./dax-perf-patterns.md#section-5-tier-3-model-optimization-patterns) |
| M2M or bidirectional relationship overhead | §5 → [MDL001](./dax-perf-patterns.md#mdl001-many-to-many-relationship-optimization) |
| Direct Lake + low parallelism or cold cache | §6 → [DL001](./dax-perf-patterns.md#dl001-v-ordering-delta-tables-for-direct-lake)–[DL002](./dax-perf-patterns.md#dl002-segment-size-and-parallelism) |

---

## Optimization Framework

### Tiers and Autonomy

| Tier | Scope | Autonomy |
|------|-------|----------|
| **Tier 1 — DAX Patterns** | Rewrite measure/UDF definitions | Auto-apply. EVALUATE/grouping identical. |
| **Tier 2 — Query Structure** | EVALUATE, grain, filters | Recommend. Wait for explicit user approval. |
| **Tier 3 — Model Changes** | Relationships, columns, agg tables, data types | High caution. Trade-offs. Suggest model copy. Warn downstream risk. |
| **Tier 4 — Direct Lake** | OneLake layout, V-ordering, rowgroup sizing | High caution. ETL/pipeline changes outside model. |

**Success criteria — Tier 1:** faster AND semantically equivalent (same row count, column count, values).
**Success criteria — Tier 2/3/4:** faster AND explicit user approval of output/structural changes.

### Requirements

- **Semantic model connection** — any client meeting both reqs below ([Trace Capture Methods](#trace-capture-methods)).
- **Trace capture** — run DAX w/ server timing trace ([Trace Capture Methods](#trace-capture-methods)).
- **Model metadata** — read measure, function, calculation group, table, relationship metadata.

### Trace Capture Methods

| Method | Scope | Capture mode | Driven by | Notes |
|--------|-------|--------------|------------------|-------|
| **`powerbi-modeling-mcp`** | Local PBI Desktop + remote (Fabric XMLA) | Live trace subscription | Tool calls (agent-friendly) | Pre-calculated FE/SE split, peak memory, result rows. |
| **TOM Trace API (ADOMD.NET / PowerShell)** | Local PBI Desktop + remote (Fabric XMLA) | Live trace subscription | PowerShell / .NET scripts | Subscribe `QueryEnd`, `VertiPaqSEQueryEnd`, `VertiPaqSEQueryCacheMatch`; derive FE/SE manually (`FE = TotalDuration − union(VertiPaqSEQueryEnd intervals)`; SE wall-clock = union of overlapping intervals, not sum). Direct Lake DBs not exposed via Desktop local AS proxy → use Fabric workspace XMLA endpoint. |
| **DAX Studio** | Local PBI Desktop + remote (Fabric XMLA) | Live trace subscription | Interactive UI | Server Timings pane: pre-calculated FE/SE. Hands-on investigation. |
| **Fabric Workspace Monitoring** (`SemanticModelLogs` Eventhouse table) | Fabric workspaces (Workspace Monitoring enabled) | Logged events, queried after the fact | KQL on Eventhouse | Per-row `OperationName`, `DurationMs`, `CpuTimeMs`; correlate via `OperationId`. After-the-fact prod analysis at scale; not for iterate-rerun loops. |

---

## Phase 1: Establish Baseline

### Step 1: Resolve All Measure and Function Definitions

Resolve every DAX expression first; partial visibility → wrong optimizations.

1. **Measure refs** in user query — every `[MeasureName]`.
2. **Fetch each expression** (name, table, DAX).
3. **Recurse** — nested `[OtherMeasure]` calls too.
4. **UDFs** if referenced.
5. **DEFINE block** inlining all resolved measures + functions.
6. **Calculation groups** — list all + item expressions; note any possibly active (affects plan of every intercepted measure).

**Example:** `[Profit Margin]` = `DIVIDE([Total Profit], [Total Revenue])` → fetch all three:

```dax
DEFINE
    MEASURE 'Sales'[Total Revenue] = SUM('Sales'[Revenue])
    MEASURE 'Sales'[Total Profit]  = SUM('Sales'[Revenue]) - SUM('Sales'[Cost])
    MEASURE 'Sales'[Profit Margin] = DIVIDE([Total Profit], [Total Revenue])

EVALUATE
SUMMARIZECOLUMNS ( 'Product'[Category], "Profit Margin", [Profit Margin] )
```

### Step 2: Gather Model Context

1. All tables — structure + storage modes (Import, DirectQuery, Direct Lake).
2. All relationships — join paths + filter propagation.

→ separates model design issues (no star schema, bidirectional rels) from DAX issues.

### Step 3: Execute Baseline (1 warm-up + 2+ measured runs)

Per run:

1. **Clear VertiPaq cache** — SE query cache only; columns stay resident.
   - Warm-up: cold (disk) → warm (resident).
   - Measured: **warm + no-cache** = ideal test state.
2. **Execute w/ trace capture.**
3. **Metrics** — Total Duration, FE/SE split, SE query count, peak memory, result rows ([Understanding FE vs. SE Metrics](#understanding-formula-engine-fe-vs-storage-engine-se-metrics)).
4. Record metrics; save full trace + baseline result (for equivalence checks).

Discard warm-up. Start w/ **2 measured runs**. Spread <20% (e.g.) → baseline = **fastest valid measured duration**; record both. Wider → add runs until range clear; discard only protocol-invalid runs (e.g. cache not cleared); fastest valid; record full range.

**Isolating measures:** many measures + noisy trace → comment out all but one (or small group), re-run, compare; repeat in groups to find dominant measures.

### Step 4: Analyze Baseline

Apply **[§2 Traces](#section-2-reading-and-diagnosing-traces)**; use **Decision Guide** to pick first §3 patterns.

---

## Phase 2: Optimization Iterations

### Step 1: Select and Apply Optimizations

Via [§3 (Tier 1)](./dax-perf-patterns.md#section-3-tier-1-dax-optimization-patterns): trace identifiers first; else DAX-only fallback patterns as hypotheses. Apply ≥1 of DAX001–DAX021.

**CRITICAL:** edit only **measure definitions in DEFINE block**. Do NOT change EVALUATE or SUMMARIZECOLUMNS grouping columns; structure identical → semantic equivalence.

### Step 2: Execute and Compare

1. Clear VertiPaq cache (warm + no-cache, as baseline).
2. Execute w/ trace capture.

**During iteration:** no warm-up (columns resident). Clear SE cache, **2 measured runs**, fastest valid if consistent; wide spread → more runs. Full baseline protocol (warm-up + measured) only for final confirmation vs original baseline.

**Evaluate:**
- **Improvement = (BaselineDuration − OptimizedDuration) / BaselineDuration × 100** (fastest valid measured durations).
- **Semantic equivalence:** this run's CSV vs baseline CSV — same row count, columns, values. Differ → semantics changed → revert. Check **immediately** after each iteration, not after several changes.

### Step 3: Iterate and Escalate

- **Meaningful gain + equivalent** → success. "Meaningful" = beyond baseline noise band (e.g. baseline 1200/1280/1310 ms → 1200 ms = noise; 900 ms = real). Present; offer optimized query as new baseline (gains compound).
- **Further rounds:** re-run Phase 1 Steps 3–4 on new baseline; re-check vs Decision Guide (new patterns may apply: fusion, materialization, etc.).
- **Within noise** → another §3 pattern or combine; re-examine trace.
- **Results differ** → revert; try another approach.
- **Tier 1 exhausted** → Phase 3 (Tier 2) w/ user approval. "Exhausted" = every signal-matching pattern tried (alone + combined), measures isolated for multi-measure queries, last 1–2 attempts at noise floor.

---

## Phase 3: Query Structure Changes (Tier 2 — User Approval Required)

> **STOP — Do not modify the query structure without explicit user approval.**

See **[§4 Query Structure Patterns](./dax-perf-patterns.md#section-4-tier-2-query-structure-patterns)** (QRY001–QRY004).

Before any change:

1. Explain change (e.g., "Group by YearMonth instead of Date reduces result rows from 365K to 12K").
2. Explain output change + perf gain.
3. Wait for explicit approval.
4. Approved → change structure, run full baseline cycle, present results.

---

## Phase 4: Model and Data Layout Changes (Tier 3/4 — High Caution, User Approval Required)

> **STOP — Do not modify the model without explicit user approval.**

See **[§5 Model Patterns](./dax-perf-patterns.md#section-5-tier-3-model-optimization-patterns)** (MDL001–MDL009) + **[§6 Direct Lake](./dax-perf-patterns.md#section-6-tier-4-direct-lake-optimization-patterns)** (DL001–DL002).

Before proceeding:

1. Present diagnosis + proposed model change.
2. Explain why model design causes bottleneck.
3. Warn: may break downstream reports + visuals.
4. Suggest model copy to experiment on.
5. Flag upstream changes needed (Lakehouse tables, Warehouse views, Power Query) — outside semantic model tooling.
6. Approved → coordinate w/ user's CI/CD.
7. After → re-run full baseline workflow to measure impact.

---

## Error Handling

- **Connection failure** — check dataset name, workspace name, XMLA endpoint. Desktop: running, note local port. Service: XMLA read/write enabled on capacity.
- **Query syntax error** — validate DAX before executing.
- **Semantic equivalence failure** — semantics changed; review filter context, aggregation grain, CALCULATE filter args. Revert, try differently.
- **No improvement** — may already be DAX-optimal; check data layout (Phase 4) or query structure (Phase 3).
- **Trace events empty** — enable server timing / trace before executing; subscribe correct events (`QueryEnd`, `VertiPaqSEQueryEnd`, `VertiPaqSEQueryCacheMatch`).

---

## Section 1: How the Engine Works

### Query Processing Architecture

Every DAX query = **Formula Engine (FE)** + **Storage Engine (SE)**.

- **FE**: all DAX — branching, context transitions, complex arithmetic, measure evaluation. **Single-threaded**; usual bottleneck in poorly written queries.
- **SE**: compressed columnar VertiPaq reads. **Multi-threaded**, very fast; only four basic arithmetic operators, GROUP BY, LEFT OUTER JOINs, basic aggregations (SUM, COUNT, MIN, MAX, DISTINCTCOUNT).
- **DirectQuery**: source = SE; FE pushes down SQL (network/source latency vs in-memory scan cost).

**Interaction:**
- FE requests ≥1 SE scans; each result = **datacache** (columns + aggregates).
- Complex queries → multiple datacaches (e.g. one builds filter set, one aggregates fact).
- Expression not SE-native → **callback** to FE row-by-row → scan effectively single-threaded.

Core principle: **max work in SE, min SE scans, zero callbacks.**

---

### xmSQL: The Storage Engine Query Language

Readable form of SE scans in traces: tables scanned, columns aggregated, filters, joins. SQL-like; differences:

**Implicit GROUP BY:** every SELECT column groups; no GROUP BY keyword.

**Computed expressions:** row-level calcs in `WITH` block w/ `:=`, used in aggregations via `@`:
```
WITH $Expr0 := ( 'Sales'[UnitPrice] * 'Sales'[OrderQuantity] )
SELECT Product[Category], SUM ( @$Expr0 )
FROM Sales
    LEFT OUTER JOIN Product ON 'Sales'[ProductKey] = Product[ProductKey]
```

**Relationship joins are LEFT OUTER unless otherwise stated:** many-side = FROM, one-side joined. Other forms (`INNER JOIN`, `REDUCED BY`, reverse joins) may appear per op.

**Semi-join projections:** `DEFINE TABLE $Filter0 ... ININDEX` — dimension scan builds key index injected into fact WHERE.

**Callbacks:** SE must compute non-native expression. `CallbackDataID` (arbitrary, most common) + specialized variants for individual FE functions (rounding, log/abs). Fixes: [DAX002](./dax-perf-patterns.md#dax002-use-summarizecolumns-for-grouped-calculations), [DAX007](./dax-perf-patterns.md#dax007-convert-boolean-tests-without-if), [DAX008](./dax-perf-patterns.md#dax008-context-transition-in-iterator), [DAX018](./dax-perf-patterns.md#dax018-keep-iterator-division-se-native).

---

### Compression, Segments, and Parallelism

**Compression** → scan speed (dictionary + run-length-style encodings). Direct Lake: Delta/Parquet layout affects load into VertiPaq; V-Order → RLE-friendly layout for read-heavy tables ([DL001](./dax-perf-patterns.md#dl001-v-ordering-delta-tables-for-direct-lake)).

**Segments** = fixed-size column chunks; unit of compression + parallelism. One CPU thread per segment → segment count caps cores per scan.

**Parallelism:** 32M rows in 2 segments → 2 threads; in 32 segments → all 16 threads — 4–8× faster, zero DAX changes.

**Segment skew matters equally:** one 15M-row segment + rest 1M → bottleneck on big one. Segments must be even.

**Diagnosing low parallelism:** **SE Parallelism Factor** = StorageEngineCpuTime ÷ StorageEngineDuration. ≈1.0 = single-threaded; 8–16 = strong. Few SE queries (1–4) + high SE Duration + factor ≈ 1.0 + clean xmSQL → too few/skewed segments; DAX won't help → data layout ([General Data Layout Best Practices](./dax-perf-patterns.md#section-5-tier-3-model-optimization-patterns), [DL001–DL002](./dax-perf-patterns.md#section-6-tier-4-direct-lake-optimization-patterns)).

---

### SE Query Fusion

Engine merges SE scans:

- **Vertical**: aggregations sharing filter context → one SE query (3 measures, same fact + filter = 1 scan). Gain scales w/ fact size.
- **Horizontal**: queries differing only in filtered column value(s) → one scan; FE partitions result.

**Why fusion breaks.** Needs compatible scan shapes (same filter context; compatible single-column filter diffs). Breakers:

- **FE chooses the branch** — SWITCH/IF between measures, or per-measure predicates materializing separate `VAND` tuples → different SE queries → [DAX017](./dax-perf-patterns.md#dax017-align-scan-shape-with-boolean-multipliers)
- **Table- or range-valued filter** — time intelligence (DATESYTD, DATEADD, etc.) injects per-measure date/range scan SE can't fold → [DAX019](./dax-perf-patterns.md#dax019-move-time-windows-outside-sibling-measures)
- **Slicing column not in the groupby** — horizontal fusion only merges grouped-by slices
- **Runtime-computed filter value** — predicate in variable = dynamic → no fusion
- **Calculation group items** — each item modifies filters → different SE query

**Trace diagnosis:** same fact + joins across SE queries → missed vertical. Near-identical, differ only by `WHERE` values → blocked horizontal. See [§3](./dax-perf-patterns.md#section-3-tier-1-dax-optimization-patterns), [§2](#section-2-reading-and-diagnosing-traces).

---

## Section 2: Reading and Diagnosing Traces

### Understanding Formula Engine (FE) vs. Storage Engine (SE) Metrics

From Analysis Services trace events.

| Metric | How to Derive | Description | Target |
|--------|--------------|-------------|--------|
| **Total Duration** | `QueryEnd.Duration` | End-to-end (ms) | Lower |
| **FE Duration** | Total Duration − SE wall-clock time | Single-threaded FE (ms) — **#1 bottleneck in most slow queries** | Lower |
| **SE Duration** | Union of overlapping `VertiPaqSEQueryEnd` intervals | Multi-threaded SE (ms) | Higher % of total |
| **SE Query Count** | Count of `VertiPaqSEQueryEnd` events | SE scans | Fewer |
| **SE CPU Time** | Sum of all `VertiPaqSEQueryEnd.CpuTime` | CPU across SE threads | Higher ratio to SE Duration |
| **SE Parallelism Factor** | SE CPU Time ÷ SE Duration | Thread utilization | Higher (>1 = multi-threaded) |
| **Cache Matches** | Count of `VertiPaqSEQueryCacheMatch` events | SE cache hits | Warm cache only |
| **Peak Memory (KB)** | From execution metrics summary | Memory during execution | Lower — high = excessive materialization |
| **SE Scan Row Count** | `volume` from `[Estimated size (volume, marshalling bytes): X, Y]` in `VertiPaqSEQueryEnd.TextData` | Rows materialized per scan | Large = SE hands FE too many rows |
| **FE %** | FE Duration ÷ Total Duration × 100 | % in FE | Lower |
| **SE %** | SE Duration ÷ Total Duration × 100 | % in SE | Higher |

> **Net wall-clock:** SE Duration = *union* of overlapping intervals, not sum. Three concurrent 100ms scans = ~100ms, not 300ms.

**Parallelism — aggregate vs. per-scan:** each scan has own `CpuTime / Duration`; healthy aggregate can hide one unparallelized scan (`CpuTime ≈ Duration`).

**FE processing gaps:** FE Duration = sum of intervals w/ no SE query running.

### Analyzing Trace Events

Fields: `EventClass`, `EventSubclass`, `TextData` (xmSQL or DAX), `Duration`, `CpuTime`, `StartTime`, `EndTime`.

**Key event types:**
- `VertiPaqSEQueryBegin` / `VertiPaqSEQueryEnd` — SE scan lifecycle; `Duration` + `CpuTime` on End; `TextData` = xmSQL.
- `VertiPaqSEQueryCacheMatch` — served from cache (no scan); count separately.
- `QueryBegin` / `QueryEnd` — whole query; QueryEnd `Duration` = total wall-clock.
- `AggregateTableRewriteQuery` — rewritten to use agg table; `TextData` = rewritten query. Present = agg hit; absent on agg-enabled model = fell through to detail table.

> **Filtering trace output:** ignore `VertiPaqScanInternal` subclass events (duplicate outer `VertiPaqScan`, internal detail e.g. `DC_KIND="DENSE"`, same timing), `CommandBegin`/`CommandEnd` (wrapper, no value), `Error` (only when errors occur).

**Per-scan derived metrics (from VertiPaqSEQueryEnd events):**

- **Rows scanned / Marshalling KB** — parse `[Estimated size (volume, marshalling bytes): X, Y]` at end of `TextData` (X = rows, Y = bytes) → per-scan materialization.
- **Per-scan parallelism** — `CpuTime / Duration`; ≈1.0 = single-threaded even if aggregate `storageEngineCpuFactor` healthy.
- **Callbacks on slow scans** — `CallbackDataID`/`EncodeCallback` in scan `TextData` pins the culprit query.

**Building an FE gap waterfall:**

FE work = gaps *between* SE events; timeline from `StartTime`/`EndTime` offsets vs `QueryBegin.StartTime`:
1. `QueryBegin` → first SE `StartTime` = FE plan compilation
2. SE `EndTime` → next SE `StartTime` = FE processing block
3. Last SE `EndTime` → `QueryEnd.EndTime` = final FE assembly
4. Overlapping SE = parallel SE; sequential = FE feeding results between scans
5. Gap >100ms = expensive FE — examine SE query *before* gap

### What to Look For

Priority order:

1. **Callbacks** — `CallbackDataID` / `EncodeCallback` in SE TextData. Fix first (DAX002, DAX007, DAX008, DAX018).
2. **High FE %** — usually + many short SE queries.
3. **High SE query count / repeated fact scans** — same fact + joins, different WHERE/aggregations → blocked fusion (SE Query Fusion).
4. **Large materializations** — SE rows ≫ result, or SE queries w/o WHERE → FE filters after materializing. DAX009.
5. **Low parallelism factor** — ≈1.0 on slow scans → data layout, not DAX (Compression, Segments, and Parallelism).
6. **High KB per SE event** — wide intermediates; fewer columns or aggregate earlier.
7. **Two-step dimension pre-scans** — dimension-only SELECT then `where predicate` on fact → restructure to one scan.
8. **Large semi-join index tables** — `DEFINE TABLE` + `ININDEX` or `WHERE ... IN` w/ hundreds of compound tuples (e.g. `(GroupByCol, FilterKey)` pairs). DAX021.
9. **Missing aggregate table hit** — agg tables exist, no `AggregateTableRewriteQuery` → detail table hit; check agg mappings + grain.

**Prioritization:** Callbacks → large FE → SE query count (DAX) → parallelism + volume (data layout). Highest-duration SE scan first; ignore 0ms cache hits.

---

### DAX vs. Data Layout: Reading the Signal

**Many SE queries + high FE time + individually short SE scans → DAX problem**

Blocked fusion, callbacks, or iterative filters → fix DAX ([§3](./dax-perf-patterns.md#section-3-tier-1-dax-optimization-patterns), [§4](./dax-perf-patterns.md#section-4-tier-2-query-structure-patterns)). *E.g.:* 109 SE queries, 30% FE → 4 SE queries, 1% FE.

**Few SE queries + low FE time + high SE duration + low parallelism → Data layout problem**

Clean DAX; slow scans from too few segments / poor compression. DAX won't help → [§5](./dax-perf-patterns.md#section-5-tier-3-model-optimization-patterns) / [§6](./dax-perf-patterns.md#section-6-tier-4-direct-lake-optimization-patterns) (General Data Layout Best Practices, DL001–DL002).

---

## Further Reading

- [Analysis Services trace events](https://learn.microsoft.com/analysis-services/trace-events/analysis-services-trace-events)
- [Horizontal fusion in Power BI and Analysis Services](https://powerbi.microsoft.com/en-us/blog/announcing-horizontal-fusion-a-query-performance-optimization-in-power-bi-and-analysis-services/)
- [Understand Direct Lake query performance](https://learn.microsoft.com/fabric/fundamentals/direct-lake-understand-storage)
