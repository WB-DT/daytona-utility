
## Contents

- [Must/Prefer/Avoid](#mustpreferavoid)
  - [MUST](#must)
  - [PREFER](#prefer)
  - [AVOID](#avoid)
- [Examples of When to Use](#examples-of-when-to-use)
- [Required Operating Rules](#required-operating-rules)
- [Dependency Checklist](#dependency-checklist)
- [Round Structure](#round-structure)
  - [Round 0 — Setup and Dependency Check](#round-0--setup-and-dependency-check)
  - [Round 1 — Audience and Job](#round-1--audience-and-job)
  - [Round 2 — Model Inventory and Scope](#round-2--model-inventory-and-scope)
  - [Round 3 — Narrative and Page Plan](#round-3--narrative-and-page-plan)
  - [Round 4 — Design Identity, Accessibility, and Delivery](#round-4--design-identity-accessibility-and-delivery)

<!-- Mode reference for the `powerbi-report-cli` skill. Loaded on demand from `skills/powerbi-report-cli/SKILL.md` when the request matches the `planning` mode. -->

# powerbi-report-cli planning mode -- Power BI Report Planning

> **Required continuation.** Then open
> `skills/powerbi-report-cli/references/planning-part-02.md` from reference
> index before producing `_brief/report-spec.md`.

Full lifecycle for new report, spec **and** post-approval implementation:

**Define -> Inspect -> Spec -> Approve -> Build -> Validate -> Publish**

## Must/Prefer/Avoid

### MUST

- Use for broad report creation needing requirements, dependency checks, approval, build sequencing.
- One focused question at a time; stop once decision clear.
- Lock `_brief/report-spec.md` + approval before implementation.
- Design → `design` mode; file mechanics → `authoring` mode. Sufficient-input
  locked-spec fast path: only focused canonical design-contract references +
  conservative defaults, not broad design workflow.

### PREFER

- Infer answers from prompt, model, PBIP files, earlier rounds; don't re-ask.
- Inspect semantic model before finalizing scope or visuals.
- Publishing optional; only when approved.

### AVOID

- Small surgical edits to existing PBIR.
- Building before locked spec approved.
- Duplicating companion skills' design or PBIR-authoring guidance.

## Examples of When to Use

New report needing (1) guided requirements + (2) path to implementation after
approval. E.g.:

- "Let's create a new Power BI report from this semantic model."
- "Help me define and then build a Power BI report."
- "Use the report playbook to start a new report."
- "Create a reusable workflow for new Power BI reports."

**Not** for small page edits (→ `authoring`). One-off critique/design **without
the full guided workflow** ("redesign this", "what should this look like?") →
`design` directly. This skill *uses* design in Rounds 3–4, doesn't replace it.

## Required Operating Rules

1. **Ask one question at a time.** `ask_user` per clarification.
2. **Run 3-5 clarification rounds maximum.** One primary question per round;
   one follow-up only if absolutely necessary.
3. **Establish the semantic-model inventory before locking the spec.** User
   gave enough tables/columns/measures/relationships to bind every visual →
   that = inventory for locked-spec-only request (single table: no relationship
   discovery). Don't inspect unrelated local PBIP/TMDL just because it exists.
   Else semantic model skill or MCP, fallback local TMDL/PBIP.
4. **Check dependencies explicitly.** Never assume Desktop, MCP, authoring,
   Fabric publishing.
5. **Produce one locked `_brief/report-spec.md` before building.**
6. **Ask for approval before implementation.** Request also says build/publish
   → post-approval scope: persist spec, ask approval, stop. No
   authoring/management load, no implementation files, no Fabric writes until a
   later reply explicitly approves.
7. **When approved, build end-to-end.** Model changes, PBIR, validation,
   Desktop preview, screenshot loop, optional Fabric publish.
8. **Local edits stay local unless publishing is approved.**
9. **Do not re-ask known answers.** Prompt/files/prior round already give
   audience, page count, delivery, scope, design → note + move on. Ask only for
   genuine ambiguity or risky tradeoffs.

## Dependency Checklist

Capture before implementation:

| Dependency | Purpose | Required When |
|---|---|---|
| Power BI Desktop | Open/reload PBIP, visual validation | Always for local preview |
| PBIP/PBIR project | File-based authoring | Always for generated reports |
| TMDL semantic model | Model persistence, source control | Model edits |
| powerbi-modeling-mcp | Inspect tables/columns/measures; create measures/columns; deploy model | Only **`Live Connected Model`** entry mode (remote Fabric model); not **`Local Model`** |
| the `authoring` mode | Validate PBIR, reload Desktop, screenshots | Authoring validation |
| the `management` mode | Create/update/download Fabric reports | Only Fabric publishing |
| Node.js | Generator-based PBIR | Recommended (reproducible) |

Unavailable → keep planning, mark phase blocked/manual; never pretend.

## Round Structure

### Round 0 — Setup and Dependency Check

Goal: semantic model, report target, tooling.

#### Entry modes — how the user is starting

Report sits on a semantic model → locate it first. Detect mode; all converge on
working-notes block below.

| Entry mode | The user is starting from |
|------------|---------------------------|
| `Local Model` | Model files on disk (`.pbip` / `.SemanticModel` / `.Report`) |
| `Live Connected Model` | Model in Fabric/Power BI workspace (link, ID, name) |
| `No Model` | Only raw data or an idea |

Not inferable/inspectable → ask once:

> What semantic model or dataset should this report use?

Local folder → `Local Model`; Fabric reference → `Live Connected Model`; "no
model yet" → `No Model`.

**`Local Model`.** Enumerate local `.SemanticModel` + `.pbip` folders in scope;
confirm which. Default path.

**`Live Connected Model`.** Any reference form → one resolution procedure →
**canonical identifier tuple** `{ workspaceName, workspaceId, modelName, modelId }`
(used by report binding + live inspection).

*Step 1 — Detect the input shape and extract what you can:*

- **Portal URL** (shape varies): `workspaceId` = segment after `/groups/`,
  `modelId` = segment after `/datasets/` or `/modeling/`. Ignore tenant
  subdomain (`app.`, `msit.`, …). `/groups/me` = *My workspace*. E.g.
  `modelView` link (both **GUIDs**):
  `https://<tenant>.powerbi.com/groups/<workspace-id>/modeling/<model-id>/modelView?...`.
- **GUID or name with the kind clear from context** (e.g. "the *evSales* model
  in the *Sales* workspace") → `modelId`/`modelName` or
  `workspaceId`/`workspaceName`.
- **Kind unspecified** (bare GUID/name) → **ask the user which it is**; never
  assume.
- **A piece is missing** → ask for it (e.g. model w/o workspace).

*Step 2 — Resolve to the full tuple.* Connection mechanics not owned here →
prefer handing to modeling capability (`powerbi-modeling-mcp` /
`powerbi-semantic-model` skill). Live connect needs **names** → resolve from
GUID/URL first via read-only lookups in
[factory-ops § Service Operations](../../powerbi-factory-ops/SKILL.md#workflow-service-operations),
incl. **reverse** (ID → name):

- `workspaceId → workspaceName`: get workspace by ID, read `displayName`.
- `modelId → modelName` (or reverse): list `SemanticModel` items in workspace,
  match `id`/`displayName`.
- **Bare `modelId`, no workspace**: unlocatable alone → search accessible
  workspaces' models, or ask user which workspace.

*Step 3 — Disambiguate lookup results.* **Zero** matches (not found/no access)
or **more than one** (name recurs across workspaces) → **ask the user** to
pick. Never guess silently.

*Then:*

- No modeling MCP connected → can't proceed: tell user it's required; connect
  it or fall back to `Local Model`.
- Round 2 inspects live model; no local TMDL needed.
- **Persist the binding:** tuple (`workspaceName`, `workspaceId`, `modelName`,
  `modelId`) + assembled `connectionString` → brief's **Semantic model
  binding** section; reuse, no re-resolving.
- **Bind the report:** pass `workspaceName`, `modelName`, `modelId` to
  `authoring` mode (authors `definition.pbir`, live `byConnection` form). Don't
  author connection string here.

**`No Model`.** **Out of scope for report planning**; model creation =
`powerbi-semantic-model` skill + modeling MCP. Never build a model here.
Point user there; resume once model exists (via `Local Model` or
`Live Connected Model`).

Then check tooling:

- Existing `.pbip`, `.Report`, `.SemanticModel` folders.
- TMDL files?
- Desktop preview automation via `powerbi-report-author preview --host desktop`?
- Modeling MCP (`powerbi-modeling-mcp`) available/establishable?
- Fabric publishing requested?

Output working notes:

```markdown
Dependency status:
- Semantic model:
- PBIP/PBIR:
- Desktop preview:
- Modeling MCP:
- Report-authoring skill:
- Fabric publishing:
- Node generator:
```

### Round 1 — Audience and Job

Goal: who + what decision/job. Both clear from prompt → summarize, don't ask.
Else ask missing piece(s), one at a time.

Audience unclear:

> Who is this report primarily for?

Recommended choices:

1. Executives / leadership — concise KPIs, trends, risks, decisions
2. Analysts — exploration, drilldowns, comparisons, tables
3. Operators — monitoring, exceptions, status, action queues
4. External audience — polished story, guided narrative, minimal slicers
5. Enthusiasts / fans — magazine-style narrative, rich visuals, rankings

Job still unclear:

> What should the report help them do?

Recommended choices:

1. Understand the overall story
2. Track performance
3. Find outliers or opportunities
4. Compare entities or segments
5. Explore individual records/profiles
6. Prepare for a recurring business review

Capture:

```markdown
Audience:
Primary purpose:
Tone:
Success criteria:
```

### Round 2 — Model Inventory and Scope

Goal: inspect model, define first-build scope; never re-ask given scope.

Prompt schema binds every requested visual → record as inventory, continue.
Locked-spec-only: no dir enumeration, other PBIP/TMDL, live connect, or broad
design reload just to reconfirm supplied facts.

Else first available, in order:

1. Semantic-model authoring skill.
2. Modeling MCP server (e.g., `powerbi-modeling-mcp-*`) — connect live, list
   tables/columns/measures/relationships, run DAX for validation.
3. Local TMDL reads (`definition/model.tmdl`, `definition/tables/*.tmdl`,
   `definition/relationships.tmdl`) when no live connection.

User-facing prompts: describe intent, no hardcoded tool names.

Summarize:

```markdown
Facts:
- table, grain, keys, useful measures

Dimensions:
- date/time, geography, entity, category, owner, status, segment

Existing measures:
- core available measures

Likely missing model work:
- measures
- calculated columns
- relationship fixes
- sort columns
- helper fields for slicers/search

Risks:
- nulls/sparsity
- inactive relationships
- high-cardinality slicers
- fields that will not filter as expected
```

Infer first-build scope from request + prior answers. User gave page count,
report type, or boundary (e.g. "build a 4 page dashboard") → no scope question;
note it:

```markdown
First-build scope:
- <focused first build / standard report / operational app / narrative report>
- inferred from: <user prompt | prior answer | model shape>
- included now:
- deferred:
```

Ask only if unclear, too broad, or risky — w/ choices tailored to inspected
model, not generic. E.g.:

> The model supports sales, products, geography, discounts, and profitability.
> For this first build, should we keep it focused on executive performance, or
> include a deeper product/customer exploration too?

### Round 3 — Narrative and Page Plan

Goal: model + scope → page architecture.

Fast path: keep supplied page plan + visual intent; consult only canonical
`design/design-brief.md` contract (+ continuation if needed); conservative
composition defaults; don't reopen broad design or ask for report shape. Else
invoke/consult `design` mode for per-page archetype routing + composition (it
owns routing; don't duplicate). Use Round 2 data shape → 2-3 report shape
options for sign-off.

Design's five archetypes: **Executive Summary**,
**Operational Monitor**, **Analytical Canvas**, **Narrative Story**,
**Comparative Benchmark**. Its guidance covers layout variants,
multi-archetype reports, cross-page variant rotation.

After applying Round 2 scope, ask:

> Which report shape should we use?

2–3 named compositions (e.g., *Executive landing + Analytical
exploration + Comparative ranking* for multi-domain, *Single
executive landing* for focused). Mark one `(Recommended)` per Rounds 1–2.

After choice, draft:

```markdown
Proposed pages:
1. <Page> — archetype — purpose — core visuals — fields/measures
2. <Page> — archetype — purpose — core visuals — fields/measures
<repeat for each approved page>
```

Capture slicers + interactions:

- Global slicers
- Page-specific slicers
- Search/prefix slicers for high-cardinality dimensions
- Drillthrough/profile pages
- Navigation model: page navigator vs. custom buttons vs. bookmark navigator (pick one primary)
- Button actions needed: Back, page navigation, bookmark, drillthrough, apply/clear all slicers, Web URL, Q&A
- Bookmarks: named saved states for narrative steps or view toggles

### Round 4 — Design Identity, Accessibility, and Delivery

Goal: lock identity, accessibility baseline, delivery target.

Fast path: conservative accessible identity, recorded in canonical contract;
stylistic variation deferred to approval; no tone/archetype catalog loads just
to pick defaults. Else invoke/consult `design` mode for identity + theme. Tone
+ signature owned by design skill — no parallel vocabulary; pick combo via its
guidance, surface to user.

Ask:

> What should this report feel like?

2–3 identity options fit to Rounds 1–2 audience/domain, each = feel + one
signature visual move. Mark one `(Recommended)`. Brand guidelines exist → one
option brand-forward.

Delivery, only if unclear:

> Where should the finished report end up?

Recommended choices:

1. Local PBIP only first
2. Publish to an existing Fabric workspace
3. Create new semantic model + report in Fabric
4. Update an existing Fabric report
5. Build local first, decide publishing later

Design defaults (design skill gotchas + base theme; auto unless overridden):

- WCAG AA contrast minimum on every text/background pair.
- No red-on-red or low-contrast palettes.
- Azure Map, not deprecated map/filledMap.
- Alt text on every chart.
- Searchable dropdown slicers for high-cardinality fields.
- Tile/list slicers only for short categorical fields.
- Detailed tables near page bottom.
- Predictable, consistent interactions.
