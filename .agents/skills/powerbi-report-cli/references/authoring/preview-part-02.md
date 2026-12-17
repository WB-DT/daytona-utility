# Report Preview - Part 2

## Contents

- [Exact command examples](#exact-command-examples)
- [Status and ambiguity](#status-and-ambiguity)
- [Preview lifecycle](#preview-lifecycle)
  - [Unsaved host changes](#unsaved-host-changes)
- [Errors and fix/retry](#errors-and-fixretry)


Continuation of `preview.md`. Open directly from skill reference index.

## Exact command examples

Hosts + capabilities:

```bash
powerbi-report-author preview --list-hosts
```

Desktop status:

```bash
powerbi-report-author preview "<folder>" --host desktop --status
```

Structured status/error = source of truth. Host reports unavailable/unsupported → surface that result; don't use underlying bridge directly.

Attach/open matching Desktop instance (no lifecycle flag):

```bash
powerbi-report-author preview "<folder>" --host desktop
```

Reload edited PBIR into matching Desktop instance:

```bash
powerbi-report-author preview "<folder>" --host desktop --reload
```

TMDL/model changes → Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`), not plain `--reload`.

Capture via matching Desktop instance:

```bash
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>\page.png"
```

Selected Desktop page:

```bash
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>\page.png" --page "<page-id>"
```

Capture all Desktop pages:

```bash
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>" --all-pages
```

Visible service preview:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>"
```

Headless service preview (agent):

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless
```

Reload edited files into live service instance:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --reload
```

Reload existing headless instance:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --reload
```

Default service page:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --screenshot "<validation-screenshot-dir>\page.png"
```

Existing headless instance:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --screenshot "<validation-screenshot-dir>\page.png"
```

One selected service page:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --screenshot "<validation-screenshot-dir>\page.png" --page "<page-id>" --scale 2
```

Capture all service pages:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --screenshot "<validation-screenshot-dir>" --all-pages --scale 2
```

Do not add `--pid` to service commands.

Service status:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --status
```

Close service preview:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --close
```

## Status and ambiguity

| Requested operation | Run `--status` first? |
|---|---|
| Selected-host open/attach | Yes |
| Selected-host reload | Yes |
| Selected-host screenshot | No |
| Selected-host status | No; status = requested op |

Before open/attach or reload → `--status` against same selected host, report folder, service binding, instance mode. Interpret under *Unsaved host changes* + host's current capabilities. `--list-hosts` only before host selected. Status = read-only preflight, not diagnostic follow-up to failed selected-host op.

- User says matching preview already running → still run status preflight before open/attach or reload.
- Host + op selected → no help, discovery, or alternative op before required preflight + requested op. Failures → terminal rule; never switch hosts or invoke direct host CLI.
- Service context incomplete → ask only for missing workspace (`--group`) and/or semantic-model (`--dataset`) GUID. No command first.
- No suitable host → report it; no fallback to direct host CLI.

## Preview lifecycle

Keep lifecycle explicit:

1. **Load** validated state into selected host.
2. **Capture every affected page**; inspect screenshots + structured diagnostics.
3. **Iterate**: edit, validate, preview again.
4. **Service host only: display** clean result in visible service preview automatically. Visible status, then visible open/attach; keep open. Skip for Desktop (workflow unchanged).
5. **Accept** only after requested result approved.
6. **Commit locally** only after approval.
7. **Publish remotely** only when user explicitly asks to publish, upload, push, or deploy current local changes. Never publish or overwrite remote report w/ local changes until user explicitly gives permission. Request doesn't ask to publish, or unsure → keep local, do not publish.
8. **Discard** only on explicit user request.
9. **Close** headless service validation instance when no further iteration expected. Do not close final visible service preview. Direct preview request → execute only named op; `--close` only when explicitly requested. Leave Desktop open.

Service preview renders unpublished local PBIR layout against published model's live data, w/o publishing/persisting local edits. Existing instance → `--reload` before `--screenshot` (capture alone doesn't re-read files). Screenshot request launching fresh instance does render before capture.

Authoring verification → selected-host status, then open/attach or reload, then screenshot, as separate commands. Host reports unsaved changes + blocks loading latest PBIR → screenshot may document current host state but can't validate new edits; report screenshot validation blocked.

Apply host-specific status contract under *Unsaved host changes*. Desktop open/attach leaves Desktop running; separately requested reload updates only report definition. `--reload-with-model` updates report definition + requests model-definition reload; doesn't refresh model data or prove freshness. Screenshot results can be partial → report every returned capture + failure; never flatten partial into success:

- **Partial envelope.** Success envelope w/ `status: "partial"` but non-zero exit → partial capture, not total failure; keep + review returned captures.
- **Unknown-page `RENDER_FAILED`.** Per-page `RENDER_FAILED` w/ message saying page id unknown to open window → page on disk but not in live window (usually added after last reload).
- **`bridgeCode` optional, non-authoritative.** Some Desktop builds set `details.bridgeCode` inside failure's `error.details` (not top of error object); val varies by build — `"BRIDGE_ERROR"`, `"PageNotFound"`, or absent. Never key diagnosis on specific `bridgeCode`; weak confirming detail only. Authoritative signal = `RENDER_FAILED` code + unknown-page id message.
- **Distinct from `PAGE_NOT_FOUND`.** Raised before capture when requested page absent from resolved report definition; reload can't conjure page definition lacks.
- **Recovery is narrow.** Only that one case, only when recovery already authorized (you initiated capture in own edit-then-review loop, or user asked you to handle capture's result). Recovery = new op sequence *after* partial envelope returns, not reload/status chained onto or preceding original screenshot request: it's 2nd of the two exceptions under *Desktop operation routing*, which still forbids fronting screenshot w/ `--reload` or `--status`. Recover: unsaved-changes preflight → reload → recapture only failed pages (one `--page` capture per failed page; whole `--all-pages` batch again only when user asked for verified complete set). User asked only for capture, nothing further → don't substitute reload, status, or other op; report partial, name failed pages + why, stop. Any other per-page failure + any `ok: false` envelope stays terminal.

### Unsaved host changes

Host may hold in-memory report edits not yet in PBIR on disk. Open/attach, report reload, report+model reload can replace that state w/ disk definition → every selected host uses status preflight before these ops. Canonical statement of safety gate; other files reference it, don't restate.

**Gated ops.** Any selected-host open/attach or reload that can re-read PBIR into live instance. Refresh request ≠ authorization to discard unsaved edits. Never gated: `--screenshot` (captures as-is, replaces no state), `--status`, `--list-hosts`.

Current Desktop status exposes unsaved state; current service preview is read-only, doesn't. When service editing adds same state, common rule below applies w/o changing authoring workflow.

```bash
powerbi-report-author preview "<folder>" --host <desktop|service> [service binding] --status
```

```json
{"data":{"state":"ready","reports":[{"folder":"...","hostInstanceId":"12345"}],
 "details":{"hasUnsavedChanges":true}}}
```

Read via `powerbi-report-author preview`. Editing-capable host reports selected instance's unsaved state at `details.hasUnsavedChanges` (under `data`), resolved from same report folder + binding the op will act on:

- **`false`** → run requested reload or bare `preview`.
- **Field absent, host currently has no editing capability** → use returned availability state to continue requested open/attach or reload (current service behavior).
- **Structured `HOST_UNAVAILABLE`** → run bare `preview` (no existing instance can hold unsaved changes). Do not reload; report failure + stop.
- **`true`, `null`, missing/non-boolean field, or any other failed status call from host whose contract exposes unsaved state** → gate failed. Report failure, stop requested open/reload. Never reinterpret as `false`. Standalone preview requests → don't ask whether automatic open/reload should proceed anyway. Mandatory post-edit validation → only explicit boolean `true` uses recovery below; missing, invalid, failed reads stay terminal.

Boolean `false` permits either op. Structured `HOST_UNAVAILABLE` permits only open/attach.

**Mandatory post-edit validation recovery.** Host reports explicit boolean `true` + blocks load required after agent-authored PBIR edits → keep disk edits, do not finish authoring task:

1. No automatic open/reload; no stale warm-window screenshot as validation.
2. Ask user to resolve unsaved state manually in selected host + confirm latest PBIR loaded.
3. After confirmation → resume directly w/ screenshots of every affected page + review. Do not rerun PBIR edits, schema validation, status, or reload.
4. User doesn't complete manual refresh → report schema validation passed, screenshot validation blocked.

Only for mandatory validation initiated by authoring workflow. Does not authorize discarding host changes, weakening gate for direct open/reload request, or turning standalone op into multi-command workflow.

"Stop" scopes to reload, not whole task. Blocked reload doesn't forbid `--screenshot`: warm capture changes nothing, stays permitted, but captures window as-is (may be stale vs disk) → say so when reporting. Applies only to reload never issued because gate blocked it; reload that ran + returned `ok: false` = host failure → report, do not capture.

This read = **read-only precondition on selected-host ops re-reading PBIR into live instance**; never replacement for op, never license for other diagnostics. Return to `powerbi-report-author preview` for op itself.

`DESKTOP_UNSAVED_CHANGES` declared in preview error contract but never emitted → never wait for it to signal unsaved work.

## Errors and fix/retry

| Error | Meaning | Code-specific correction |
|---|---|---|
| `HOST_UNAVAILABLE` | Requested host / matching live instance unavailable | During mandatory status preflight: result establishes no matching Desktop instance → proceed to plain open/attach; reload → report failure + stop. Before host selection + host unknown → `preview --list-hosts`. After selected Desktop op → report no match. Message "Several Power BI Desktop instances have this report open." → several windows hold same report, listed in `details.candidatePids`: report candidate pids, ask user to close others so exactly one window holds report; retry only after user confirms. Never close/kill Desktop window yourself |
| `REPORT_NOT_PUBLISHED` | Required semantic model unavailable or no embed URL | Resolve/publish model prerequisite only when explicitly authorized; never publish local report WIP as preview side effect |
| `CAPABILITY_UNSUPPORTED` | Host lacks requested capability | Report it; never substitute another host or op |
| `WORKSPACE_REQUIRED` | Service needs workspace context | Ask for workspace GUID, pass via `--group` |
| `INVALID_OPTION` | Required/supported args wrong | Service → supply both `--group` + `--dataset` or fix flagged option. Desktop → parser text ≠ correction |
| `AUTH_REQUIRED` | Service auth unavailable/expired | Report auth requirement |
| `PAGE_NOT_FOUND` | Requested page unavailable | Fix `--page` ID (valid IDs from `preview-pages`) or omit for default page |
| `REPORT_PATH_INVALID` | Folder can't resolve to required report project | Ensure owning `.pbip` exists before initial command |
| `PARAMETER_FORMAT_INVALID` | Option has invalid format | Fix flagged val to `expected` shape — e.g. `--scale` integer 1 to 3 |
| `RENDER_FAILED` | Host couldn't render request | Command shape not at fault; report host-side failure (per-page `RENDER_FAILED` in partial capture → *Preview lifecycle*) |

Every row subject to terminal rule except open/attach preflight `HOST_UNAVAILABLE` case: supplied `correction` object → apply to same op, retry once; none → report failure + stop, no further tool call. Never insert validation or other lifecycle command. Multi-instance `HOST_UNAVAILABLE` retry is user-mediated (user changes environment, not command) → not a retry under terminal rule. Review successful images w/ screenshot-review.md (see `screenshot-review.md`).
