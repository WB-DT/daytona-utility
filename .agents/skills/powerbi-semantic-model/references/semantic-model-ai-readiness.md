# Semantic Model AI Readiness Guidelines

Rules for preparing Power BI semantic model for conversational BI in Microsoft Fabric (Copilot for Power BI, Data Agents, other natural-language consumers).

## Consumption Mode Decides the Investment

Ask user which consumption methods planned before scoping review.

| Consumption                         | Required Model Investment                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Reports or Ad-hoc model exploration | Standard star schema, explicit measures (see [modeling-guidelines.md](./modeling-guidelines.md)).                     |
| Conversational BI / Copilot         | Above PLUS: business-friendly naming, synonyms, AI-optimized descriptions, AI instructions, AI schema.               |
| Both                                | Full investment in report design + Copilot readiness.                                                                 |

## Core Principles

- **Foundation first** - AI instructions can't rescue weak model. Star schema, explicit measures, correct data types = prerequisites, not polish.
- **Literal interpretation** - Copilot reads names/descriptions literally. `AMT` ≠ `Sales Amount` to LLM.
- **Explicit over implicit** - implicit measures, report-defined extension measures, hidden business logic = invisible to AI. Must be reachable by NL → must live in model as explicit measure w/ metadata.
- **Iterate from observation** - write descriptions + AI instructions from real user prompts + Copilot answers. Do not guess.

## Supported Editing Routes

Use supported route per item. Product support policy, not statement on what's technically possible via internal/serialized formats.

| Semantic Model Objects                                                                                   | Supported editing route                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **TOM metadata** - names, descriptions, relationships, measures, hidden flags, data types, summarization | **Agent-editable.** Apply approved changes via MCP or TMDL.                                                                                                                                                                                                                                |
| **Prep data for AI artifacts** - AI instructions, AI Data Schema configuration & synonyms, Verified Answers | **User-configured.** Agent may assess + draft recommendations; user reviews + applies via Power BI "Prep data for AI" experience. Do not directly author/modify persisted representation. See sections [4](#4-ai-instructions), [5](#5-ai-data-schema), [6](#6-verified-answers). |

> **Preservation requirement:** existing Prep data for AI artifacts = user-authored model state. Preserve unchanged during unrelated MCP, TMDL, deployment, metadata ops. Do not remove, regenerate, normalize, or rewrite opaque/unrecognized metadata. Workflow can't guarantee preservation → stop before writing, route change via supported Power BI tooling.

Findings: tag each **Agent-editable** or **User configuration - Prep data for AI** → user sees what agent applies vs what needs user review + config.

**Important:** can't edit any metadata → refer user to [copilot-prepare-data-ai](https://learn.microsoft.com/power-bi/create-reports/copilot-prepare-data-ai) docs.

## Prerequisites

Before review:

- Confirm Copilot enabled for org.
- Confirm Power BI Q&A enabled for model.
- PBIP → verify `definition.pbism` `settings.qnaEnabled` = `true`.

## Readiness Checklist

Structure for any Copilot readiness review. Sections ordered: do not skip ahead; section 1 fails → fixing section 4 won't help.

## 0. Gathering Business Context

Gather context before writing descriptions/AI instructions. Do not assume.

1. Interview user: business process, key metrics, common questions, known ambiguity.
2. Review existing reports on model → their questions = questions Copilot will get.
3. Inspect measure names for business-logic patterns (`YTD`, `MTD`, `vs Plan`, `vs LY`).
4. Identify contentious metrics: margins, budgets, forecasts often have competing team definitions → highest-value AI instruction targets.
5. Capture org vocabulary: departments' different terms for same concept → synonyms.

### 1. Model Architecture (Foundation)

Without this, Copilot output poor regardless of other config. Full rules → [modeling-guidelines.md](./modeling-guidelines.md); here = Copilot-critical items.

**DO:**
- Star schema w/ clear fact + dimension tables. Avoid flat, denormalized, pivoted structures.
- Correct `dataType` on all columns; Copilot derives summarization + filter behavior from it.
- Explicit DAX measures for every key metric; implicit aggregations not reliably accessible.
- Anticipate common questions: predefined measures users likely request (e.g., `YTD Sales`, `MoM Growth`, `ROI`, `CAC`, `LTV`) → more reliable answers.
- Consolidate or clearly differentiate duplicate/overlapping measures.
- Logical hierarchies on dimensions for drill-down (e.g., `Year > Quarter > Month > Day` on date; `Country > State > City` on geography).
- `summarizeBy` correct on numerics; esp. `None` for IDs, year, month number, postal codes, etc. → no accidental sums.
- `isDefaultLabel` on each dimension's natural label column → Copilot finds default "name" column (e.g., **Product Name** in **Product**).

**DON'T:**
- Unused columns/tables → pollute Copilot schema, raise wrong-field risk.

### 2. Model Naming

One of highest-impact changes. Full rules → [naming-conventions.md](./naming-conventions.md).

**DO:**
- Human-readable names on every visible table, column, measure (e.g., `Transaction Amount`, not `TR_AMT` or `tr_amt`).
- Visible names in Copilot query language (typically English), even if source uses another.

**DON'T:**
- CamelCase, snake_case, UPPER_CASE, technical abbreviations on visible objects.
- Single name when users use several terms → add synonyms.

### 3. Descriptions

Context names can't convey. AI-consumer descriptions ≠ human-user descriptions.

**DO:**
- `description` on every visible table, column, measure.
- **Concise: Copilot reads only first 200 characters.** Front-load key info (preferred usage, disambiguation, units).
- Make implicit knowledge explicit; don't restate field name.
- Copilot-focused content: preferred-usage guidance, disambiguation vs similar fields, expected grain, units.
- Calculation Groups: *items* not surfaced as metadata → use calc group **column** description to enumerate items + usage (e.g., "Use with measures and date table for: Current, MTD, QTD, YTD, PY, YOY, YOY%"). Same 200-char limit.
- Both audiences → human detail in `description`, Copilot routing rules in [AI instructions](#4-ai-instructions).

**DON'T:**
- AI-only generated descriptions w/o business context → restate structure. Always validate w/ user or domain expert.
- Contradictory descriptions across related fields (column + measure descriptions must agree).

### 4. AI Instructions

Freeform text Copilot reads automatically; among most impactful conversational BI controls.

> **Supported route:** agent may analyze model + draft AI instructions for user review. User applies via Power BI "Prep data for AI" experience. Do not directly edit persisted representation; preserve existing instructions during unrelated changes. See [Supported Editing Routes](#supported-editing-routes).

**DO:**
- Metric routing for ambiguous terms ("when users ask about margin, use `[Standard Margin]`").
- Terminology/abbreviations tied to model objects (e.g., "TMS = Total Media Spend, use measure `[Total Media Spend]`").
- Time-period definitions (fiscal year start, busy season, reporting cadence).
- Date field disambiguation ("`Order Date` is the primary date; `Ship Date` is only for logistics analysis").
- Default groupings/analysis preferences ("always analyze sales on a quarterly basis").
- Prioritized tables per question type ("for retail insights, prioritize the `CustomerSegmentation` and `SalesChannel` tables").
- Clarification-asking rules ("when a user asks about product sales, always ask for clarification on location").
- Polarity / direction-of-good ("a lower attrition % is positive").
- Guidance for Calculation Groups, DAX UDFs, Field Parameters when present.
- Visualization preferences (chart types to prefer/avoid).
- Concise; no contradictions w/ descriptions or each other.
- Ref fields by proper fully qualified names.

**DON'T:**
- Duplicate large business-logic blocks already in descriptions.
- Encode what should be measure, synonym, or relationship.
- Restate descriptions/model metadata.
- Rely on instructions for hard rules; LLM may ignore. Non-negotiable → fix model.
- Exceed 10,000 characters

### 5. AI Data Schema

Controls tables/columns/measures exposed to Copilot + synonyms for them. Correct scope → no confusion from helper objects.

> **Supported route:** agent may draft AI Data Schema recommendations for user review. User applies via Power BI "Prep data for AI" experience. Recommend AI-schema visibility change only when desired AI visibility ≠ model default visibility (e.g., measure visible for reports/ad-hoc but excluded from AI agents). Do not mirror report-model visibility as AI-schema change. See [Supported Editing Routes](#supported-editing-routes).

**DO:**
- Include only objects business user would meaningfully ask about.
- Include all dependents of selected measures (any referenced column/measure must also be visible to Copilot).
- Exclude helper measures, intermediate calcs, technical bridge tables.
- Exclude duplicate/overlapping measures.

**DON'T:**
- Default "expose everything" → dilutes signal for field selection.

### 6. Verified Answers

Pre-built report visuals Copilot returns for specific questions. Detailed authoring out of scope (needs report-layer work + live Power BI testing).

> **Supported route:** Do not edit Verified Answers automatically. Suggest candidates; ask user to configure via Power BI "Prep data for AI" experience. See [copilot-prepare-data-ai](https://learn.microsoft.com/power-bi/create-reports/copilot-prepare-data-ai-verified-answers) docs + [Supported Editing Routes](#supported-editing-routes).

**DO:**
- From measure names + descriptions → recommend top five questions for Verified Answers.
- Prompt user to configure in Power BI "Prep data for AI" UI; do not author Verified Answers from this skill.
