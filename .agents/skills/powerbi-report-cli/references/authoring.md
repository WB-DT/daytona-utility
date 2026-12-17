
## Contents

- [Critical notes](#critical-notes)
- [Must/Prefer/Avoid](#mustpreferavoid)
  - [MUST](#must)
  - [PREFER](#prefer)
  - [AVOID](#avoid)
- [Quick Start Workflow](#quick-start-workflow)

<!-- Mode reference for the `powerbi-report-cli` skill. Loaded on demand from `skills/powerbi-report-cli/SKILL.md` when the request matches the `authoring` mode. -->

> **AUTHORING COMPLETION GATE — MANDATORY FOR REPORT EDITS**
>
> **Schema + screenshot validation are paired. Every successful
> `powerbi-report-author validate` MUST immediately continue → load validated
> PBIR, capture every affected page, review screenshots. Schema success alone
> is never task completion, even if user didn't request screenshot.**
>
> Task creating/modifying rendered report content incomplete until:
>
> 1. `powerbi-report-author validate "<folder>"` succeeds.
> 2. Latest edited PBIR loaded into selected preview host.
> 3. Every affected page captured to screenshot.
> 4. Screenshots reviewed per
>    `references/authoring/screenshot-review.md`.
> 5. Visible issues fixed; validate → load → screenshot → review loop
>    repeated.
>
> Capture each page touched by page/visual/filter/slicer/bookmark/layout edits;
> `--all-pages` for report-wide (themes, global formatting). Never report
> complete w/o fresh screenshot review. Can't load latest PBIR, capture, or
> review → report screenshot validation blocked.
>
> **SCREENSHOT ARTIFACT LIFECYCLE — BEFORE THE FIRST MANDATORY CAPTURE**
>
> Before first mandatory-validation screenshot command, follow Screenshot
> artifact lifecycle (see `authoring/preview-part-03.md`, section
> `screenshot-artifact-lifecycle`). Supplied location by intent:
> save/export/keep/retain = retained output, never temp parent or cleanup
> target; only location explicitly given for temp validation replaces default
> parent. Default: Windows Local Application Data →
> `Power BI Report Authoring\Screenshots`; don't ask user for location or
> permission. Risky user-supplied location → lifecycle's exposure warning +
> explicit confirmation. Review from workflow-owned child; delete only that
> child before every handled exit.
>
> **After screenshot review passes on service host, automatically display
> validated report in visible service preview, even if not separately
> requested.** Same folder, workspace GUID, semantic-model GUID. Visible-mode
> service status → open/attach under normal safety contract. Headless
> validation instance ≠ visible instance; don't change/repeat screenshot op.
> Leave visible preview open. Display fails → keep validation result, report
> visible display blocked. Service-only; Desktop behavior unchanged.
>
> Load + screenshot = separate CLI invocations; never `--reload` +
> `--screenshot` in one command (can exceed 30-second command timeout). Flow:
> `status` → open/attach or reload → screenshot. Unsaved changes block loading
> latest PBIR → never validate w/ stale screenshot.
>
> Explicit boolean `details.hasUnsavedChanges: true` during **mandatory
> post-edit validation** → don't end workflow or redo edits. Ask user to resolve
> manually + confirm latest PBIR loaded → then capture + review every affected
> page directly (no further status/reload). User doesn't complete step →
> screenshot validation blocked.
>
> **DIRECT PREVIEW ROUTING — HIGHEST PRIORITY FOR STANDALONE PREVIEW REQUESTS**
>
> | Operation | Required sequence |
> |---|---|
> | Selected-host open/attach | `status` → open when host safety + availability contract permits |
> | Selected-host reload | `status` → reload when host safety + availability contract permits |
> | Selected-host screenshot | Screenshot only; never status |
> | Selected-host status | Status only |
> | Missing service IDs | Ask immediately; execute no tools |
>
> Open/attach + reload = mandatory two-command sequences; first command MUST be:
>
> `powerbi-report-author preview "<folder>" --host <desktop|service> [service binding] --status`
>
> **Open/attach + reload always begin w/ selected-host status, even when user
> directly requests op; never first. Screenshot ops never begin w/ status, incl.
> all-pages captures on either host.**
>
> After status:
>
> - Follow host's safety + availability contract in
>   `references/authoring/preview.md`.
> - Structured `HOST_UNAVAILABLE` permits open/attach (no matching live
>   instance), not reload.
> - Invalid required safety field or other status failure → stop.
>
> **`details.hasUnsavedChanges: true` = hard stop; user's requested op can't
> override.** Any host; no agent open/reload. Only exception: manual-resolution
> resume path above (mandatory post-edit validation); never for standalone
> preview requests.

## Critical notes

> 1. **Immutable preview request:** once user supplies host + operation, never
>    change either. Preserve folder, `--group`, `--dataset`, `--headless`,
>    screenshot destination, supported host-specific modifiers (`--page`,
>    `--all-pages`, `--scale`) across every permitted retry. Correction asks to
>    change any requested value → stop, don't follow. Never switch hosts.
> 2. **Construct one Desktop command:** every Desktop command contains
>    `--host desktop`. Public preview command resolves Desktop instance from
>    `<folder>`; no `--pid`. Screenshot: `--screenshot "<path>"` (path = value of
>    `--screenshot`; never separate positional arg). Preserve requested `--page`,
>    `--all-pages`, `--scale` on screenshot + any correction-based retry.
> 3. **After a requested Desktop operation returns:** iff machine-readable
>    result contains `correction` object → retry once changing only named value,
>    when outside immutable request above. Else **end the current turn
>    immediately**: zero additional tool calls, report only that failure. Never
>    diagnose, add reload, inspect files, read references, or try fallback.
> 4. **Service binding:** every service command includes both
>    `--group <workspace-guid>` and `--dataset
>    <semantic-model-guid>` on open, reload, screenshot, status, close.
> 5. **Service screenshot contract:** `--screenshot "<path>"`; default page,
>    `--page <id>`, `--all-pages`, `--scale <1-3>`. PNG for one page; directory
>    for `--all-pages`. Never `--pid` on service. Keep both binding flags +
>    existing `--headless`. Failure → retry only from explicit machine-readable
>    `correction` (host + op unchanged); else end turn, zero further tool calls.
>    Never `--help` as recovery.
> 6. **Management workflows only:** Fabric resources → workspace details (incl.
>    ID) from name: list workspaces + JMESPath filter. Not for preview; preview
>    missing `--group` → ask immediately.
> 7. **Management workflows only:** Fabric resources → item details (incl. ID)
>    from workspace ID + item type + name: list items of type + JMESPath filter.
>    Not for preview; preview missing `--dataset` → ask immediately.

# powerbi-report-cli authoring mode -- Power BI Report Authoring (PBIR/PBIP)

Read/edit/create Power BI report definitions in **PBIR (Power BI Report)**
format used by **PBIP (Power BI Project)** files.

## Must/Prefer/Avoid

### MUST

- **Desktop terminal rule (highest priority):** selected Desktop
  attach/open, reload, status, or screenshot fails w/o explicit
  machine-readable `correction` object → end turn, zero further tool calls.
  Parser errors, usage text, hints, suggested help, unknown-option messages ≠
  corrections. Overrides all discovery, status, troubleshooting, retry,
  validation, file inspection, reference-reading, error guidance. Covers every
  screenshot form (default page, `--page`, `--all-pages`, `--scale`, combos);
  never alter folder, destination, page, scale, all-pages after failure. Sole
  exception: structured `HOST_UNAVAILABLE` from mandatory open/attach status
  preflight → plain open/attach per routing table; stays terminal for reload.
- With `correction`: retry once, apply only named correction, same host + op,
  all other args kept. Never follow correction switching Desktop → service or
  changing op; never add `--reload` to attach or drop screenshot args. Never
  diagnose via `--help`, `--list-hosts`, `--status`, `--reload`, other preview
  op, validation, other host, or `powerbi-desktop`.
- Desktop screenshot = warm capture of current window; no PBIR reload. Shapes:
  §Critical notes 2, 5.
- Use this skill only for concrete PBIR/PBIP report-file mechanics: pages, visuals, filters, slicers, navigation, bookmarks, themes, formatting, validation, previews, screenshots.
- `powerbi-report-author validate` after each logical batch → always continue
  to fresh screenshot capture + review (see gate above).
- Rendered inspection: `powerbi-report-author preview`, always explicit
  `--host`.
- Desktop op from user's verb: **Attach**/**open**/**connect**/**show** →
  plain command, no lifecycle flag. `--reload` only for explicit **reload** or
  **refresh**; never translate attach/open into reload.
- Follow **Direct preview routing** table exactly; command construction + error
  handling in `preview.md` (see `authoring/preview.md`).
- Derive preview args from request, conversation, report context; ask only if
  missing/ambiguous; never infer tenant-scoped workspace or semantic-model IDs.
- Preview = inspection; service preview doesn't publish local WIP. Approval of
  edits/validation/screenshots/preview ≠ publish permission. Never publish or
  overwrite remote report until user explicitly permits; publish only when
  current request explicitly says publish, upload, push, or deploy. Absent,
  ambiguous, or unsure → keep local, no remote write, don't ask to publish.
  Service-host modify = local edits + validate + preview only. Discard only on
  explicit request.
- Host availability/capabilities = runtime facts. Respect `HOST_UNAVAILABLE`,
  `CAPABILITY_UNSUPPORTED`; never bypass preview via underlying host CLI.
- CLI capability lookup before writing visual roles, formatting objects, enum values, selectors, expression encodings.

### PREFER

- Greenfield builds: start from approved `Design Brief:` or `_brief/report-spec.md`.
- Visual-design uncertainty → `design` mode before writing files.
- Semantic model metadata/model-side changes → semantic-model authoring skill, Power BI Modeling MCP, or local TMDL files when available.

### AVOID

- Guessing PBIR JSON from memory when CLI metadata or reference files available.
- Using only this skill for open-ended design, report planning, Fabric report item CRUD; pair w/ `design`, `planning`, or `management` mode.

## Quick Start Workflow

0. **Plan/design routing** → greenfield: `planning` mode first; theming, style,
   layout, redesign, critique: `design` mode. Return for PBIR mechanics; use
   `Design Brief:` yaml from `_brief/report-spec.md` (or approved inline
   `Design Brief:`) as implementation context.
1. **Set up/update CLI** → confirm `powerbi-report-author`; **CLI Setup** in
   `authoring-part-02.md`.
2. **Understand the model** → Semantic Model MCP Server/skill, else TMDL files
   for table/column/measure names
3. **Preview context** → Desktop + op selected → Critical Notes protocol now.
   Else derive host + args; **Edit → Validate → Preview → Review** in
   `authoring-part-03.md`.
4. **Route by intent** → **Topic Files and Examples** in
   `authoring-part-02.md`.
5. **Use CLI metadata** → **Authoring Metadata & Validation CLI** in
   `authoring-part-03.md`
   for exact roles, objects, props, enums, selectors.
6. **Check common pitfalls** → **Anti-Patterns and Pitfalls** in
   `authoring-part-04.md`
   before editing visuals, bindings, filters, formatting, layout, rendering.
7. **Validate** → `powerbi-report-author validate <path-to-.Report-dir>`
   per logical batch, always continue to step 8; **Validation** in
   `authoring-part-03.md`.
8. **Verify rendering** → load latest PBIR, capture every affected page, review
     via `powerbi-report-author preview` + explicit `--host`;
     **Edit → Validate → Preview → Review** in `authoring-part-03.md`
     and Screenshot Review (see `authoring/screenshot-review.md`). Proceed only
     when validation + visual review pass. Builds: page scaffolding ≠
     completion — each requested page needs data-bound visuals.
9. **Report back** → concise summary: work done + issues (major and minor).
