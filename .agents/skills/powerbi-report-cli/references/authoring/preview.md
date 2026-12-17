# Report Preview

## Contents

- [Core workflow](#core-workflow)
- [Host selection](#host-selection)
  - [Desktop operation routing](#desktop-operation-routing)
- [Argument selection](#argument-selection)


Runbook for rendered inspection after PBIR validation. Always route via `powerbi-report-author preview`; never invoke/describe underlying Desktop or service host implementation directly.

> **Required continuations.** Runbook continues in `preview-part-02.md`, `preview-part-03.md`, `preview-part-04.md`. Section named there → open that continuation; do not resolve it as fragment in this file.

### Direct topic routes

Open named file directly; do not search authoring reference tree first:

| Request or decision | Read |
|---|---|
| Desktop status, open/attach, reload, unsaved-state handling, exact command examples | `preview-part-02.md` |
| Screenshot destination, retention, temp validation, exposure warning, cleanup | `preview-part-03.md` |
| TMDL/model changes, `--reload-with-model`, processing, DAX verification | `preview-part-04.md` |
| Reviewing captured report images | `screenshot-review.md` |

## Core workflow

1. Edit report files.
2. Run `powerbi-report-author validate "<folder>"`.
3. Derive preview host + args from request, conversation, report context.
4. Open or reload preview so it has latest PBIR.
5. Follow screenshot artifact lifecycle in `preview-part-03.md`: classify retained output separately, then select + create workflow-owned temp validation screenshot dir.
6. Capture every affected page, review screenshot files. Fix, validate, repeat.
7. Service host + review passes → automatically display validated report in visible service preview.
8. Delete only workflow-owned temp screenshot dir; never delete explicitly retained output.
9. Accept result only after review. Keep changes local. Never publish or overwrite remote report w/ local changes until user explicitly gives permission; request doesn't ask to publish, or unsure → do not publish. Discard local changes only when explicitly requested.

Step 2 success never ends workflow: every schema validation continues through loading validated PBIR + screenshot validation of every affected page.

Preview = inspection. Service preview renders local edited PBIR layout against published semantic model's live data; does not publish/persist local edits; no published report ID needed.

Successful service screenshot review always continues to visible display, w/o user asking. Reuse validated folder + same `--group` / `--dataset`; run visible-mode status first, then open/attach w/o `--headless` when permitted. Headless + visible service previews = separate instances → final display doesn't alter/repeat completed screenshot validation. Leave visible instance open. Can't display → report display blocked, w/o invalidating already-passed screenshots. Service host only: adds no Desktop command, changes no Desktop routing, op, failure handling, or lifecycle rule.

Authoring task → screenshot capture + review = mandatory completion steps, not optional output. Page-scoped edits → screenshots of each affected page; report-wide → `--all-pages`. Load/reload + screenshot = separate CLI invocations (combined rendering + capture can exceed 30-second command timeout). Standalone request to capture current warm view → direct screenshot routing below; no implicit open, reload, or status.

## Host selection

Request identifies local Desktop → `--host desktop`. Preview command = source of truth for Desktop availability, capabilities, instance matching, errors (vary w/ installed CLI, bridge, Desktop build, live instances). Do not bypass by calling `powerbi-desktop` directly.

Desktop preview req owning `.pbip` project file for selected `.Report` folder. None → report prerequisite; do not silently switch to service.

Desktop preview resolves report from `<folder>`; never terminates Desktop. Plain command = open/attach, no lifecycle flag; issue only when unsaved-changes preflight in *Unsaved host changes* passes w/ boolean `false`. Instance already holds report → attaches + re-reads PBIR into that window. No `--pid`. Positional arg accepts `.Report` folder, dir containing `definition/`, or owning `.pbip` file; explicit `.pbip` always wins over folder-based resolution (use once user names owning project for otherwise unresolvable folder).

### Desktop operation routing

User selects Desktop + requests specific op → execute only that op, preceded only by unsaved-changes `--status` preflight when exception list below requires it:

> **Construction rule:** every Desktop command explicitly has `--host desktop`, never `--pid`. Every screenshot has `--screenshot "<path>"`; output path = val of `--screenshot`, not separate positional arg. During screenshot request, every executed `preview` command (incl. structured-correction retry) has that flag + destination; never replace screenshot w/ attach, reload, status, help, or host discovery.
>
> **Terminal rule (the single retry policy):** after command runs, any failure w/o explicit machine-readable `correction` object ends Desktop workflow. No more tool calls. Error message, hint, usage output, unknown-option response, suggestion to run help ≠ structured correction. `correction` object *present* → retry same op **once**: patch original command w/ only named correction; keep op, host, folder, screenshot destination, bindings, headless mode, screenshot modifiers unchanged (screenshot retry still carries `--screenshot "<same-path>"`). Correction asks to change one of those requested vals → stop instead. Overrides every discovery, status, troubleshooting, error-table instruction below; applies equally to default-page, `--page`, `--all-pages`, `--scale` screenshots. After failure: do not inspect folder, search for `.pbip`, change paths, or alter any screenshot modifier. Requested host + op immutable: never switch Desktop → service or replace attach/reload/screenshot w/ another lifecycle op, even if correction recommends it.
>
> **What counts as failure:** `ok: false` envelope (command didn't do its job). `ok: true` + `status: "partial"` is **not** failure for this rule, even though it exits non-zero + has per-page `failures[]` entries: command ran, returned captures valid. Report every capture + every failure; see *Preview lifecycle* for the one per-page cause you may act on.

| Requested operation | Command shape |
|---|---|
| Attach/open | `powerbi-report-author preview "<folder>" --host desktop` |
| Reload | `powerbi-report-author preview "<folder>" --host desktop --reload` |
| Reload report and model | `powerbi-report-author preview "<folder>" --host desktop --reload-with-model` |
| Screenshot | `powerbi-report-author preview "<folder>" --host desktop --screenshot "<path>" [--page <id> | --all-pages] [--scale <1-3>]` |

Selected-page screenshot adds `--page <id>` → one PNG. All-pages adds `--all-pages` → writes to dir. E.g.:

```bash
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>" --all-pages --scale 2
```

Desktop screenshot = warm capture: snapshots current window as-is, no PBIR reload. Latest on-disk edits must render → separate explicit `--reload` before capture. Reload reports `LIVE_WINDOW_RELOADED`; `--screenshot` always reports `LIVE_WINDOW_NOT_RELOADED` (describes only screenshot op, says nothing about prior reload). Establish freshness from reload's `LIVE_WINDOW_RELOADED`, not screenshot marker.

`LIVE_WINDOW_NOT_RELOADED` advisory suggests refreshing w/ plain `preview <folder> --host desktop`. Use `--reload` instead: plain form = attach/open in this protocol; rule against translating attach into reload beats advisory wording.

**attach**, **open**, **connect**, **show** = attach/open; never append `--reload`. PBIR-only **reload** / **refresh** → `--reload`. TMDL/model files changed → Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`) w/ `--reload-with-model`; never substitute plain `--reload`. Standalone Desktop op; never combine w/ `--reload` or other op flag. No `--pid`; instance resolved from `<folder>`.

Before requested op: no validation, `--help`, `--list-hosts`, `--reload`, or other lifecycle command; no switch to service; no direct `powerbi-desktop`. **Exactly two exceptions**, nothing else:

1. Unsaved-changes `--status` preflight before `--reload`, `--reload-with-model`, bare `preview` (forms re-reading files into live window). Open/attach → proceed on explicit boolean `false` or structured `HOST_UNAVAILABLE`. Either reload form → proceed only on explicit boolean `false`; `HOST_UNAVAILABLE` terminal. `true`, missing, invalid, or any other failed status read → stop, report safety-gate failure, no open/reload. Standalone preview request → stop; never ask whether automatic open/reload should proceed despite failed gate. During mandatory post-edit validation, explicit boolean `true` → manual-resolution resume path under *Unsaved host changes*. Preflight never before screenshot on either host. See *Unsaved host changes*.
2. Partial-capture recovery under *Preview lifecycle* — new sequence *after* partial returns, never fronted onto original capture.

Screenshot request = capture only: never reload or check status first.

Execute constructed Desktop command once; retry only per Terminal rule above. No `correction` object → stop + report failure immediately, no further tool call. Never diagnose w/ `--help`, `--list-hosts`, `--status`, `--reload`, another preview op, validation, different host, or `powerbi-desktop`.

Service rendering requested → `--host service`. Req `--group <workspace-guid>` + `--dataset <semantic-model-guid>`. Never infer tenant-scoped GUIDs.

User selected service but omitted either id → ask immediately + stop before running any command or searching project files. Ask only for missing workspace GUID (`--group`) and/or semantic-model GUID (`--dataset`). Do not run `--list-hosts`, validation, status, or preview first; do not inspect report for tenant-scoped IDs. No offers about headless mode, screenshots, pages, name resolution, publication, or unrelated validation.

Service host + both ids + specific op supplied → keep both binding flags unchanged. Status or screenshot → execute directly. Before service open/attach or reload → service status w/ same binding + instance mode, then *Unsaved host changes*. Service screenshot: `--screenshot "<path>"`; supports default-page, `--page <id>`, `--all-pages`, `--scale <1-3>`. PNG destination for one page; dir for `--all-pages`. Existing instance headless → keep `--headless`. Host + op immutable.

Before host selected + availability/capabilities unknown → run:

```bash
powerbi-report-author preview --list-hosts
```

`--list-hosts` = choose host only; not replacement for status on host user already named; never to diagnose failed selected-Desktop op. E.g. Desktop preview status check:

```bash
powerbi-report-author preview "<folder>" --host desktop --status
```

Request distinguishes Desktop vs service → don't guess host. Don't infer workspace / semantic-model IDs.

Always pass `--host` for report ops; default may select wrong rendering env.

## Argument selection

Derive every arg already established by request, conversation, report context. Ask only when required val missing/ambiguous.

- `--host desktop|service`: required host selection.
- `--group <id>`: service workspace GUID; req for every service command.
- `--dataset <id>`: published semantic-model GUID; req for every service command.
- `--headless`: service agent mode, no visible browser window.
- `--status`: inspect existing live preview instance for selected host.
- `--reload`: re-read edited PBIR into existing preview instance. Headless service instance → include `--headless`. Every host → status preflight under *Unsaved host changes* first.
- `--reload-with-model`: Desktop only. Re-read edited PBIR + TMDL/model files. Only via Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`), incl. req processing + DAX verification. Status preflight first.
- `--screenshot <path>`: PNG file for default-page or `--page` capture; dir for `--all-pages`.
- `--page <id>`: one page by ID or display name. ID from `powerbi-report-author preview-pages "<folder>"` (`name` = page ID, `displayName` = label; reads from disk, no running Desktop needed). Both hosts. Not w/ `--all-pages`.
- `--all-pages`: every page into `--screenshot` dir. Both hosts.
- `--scale <1-3>`: optional, both hosts; default 2.
- `--close`: tear down service browser preview instance. Never to close Desktop (user-owned).

Service binding stays `--group` + `--dataset`; do not invent `--workspace` or `--report-id`. Mandatory authoring validation → select `<validation-screenshot-dir>` via Screenshot artifact lifecycle (see `preview-part-03.md`, section `screenshot-artifact-lifecycle`). `<validation-screenshot-dir>\<descriptive-name>.png` for one page; dir itself for `--all-pages`. Never current-dir-relative path or path inside PBIP project.

Ops opening/capturing service instance → keep visible/headless mode consistent. Live instance opened w/ `--headless` → include `--headless` on `--screenshot` too; else binding replaced by visible instance.
