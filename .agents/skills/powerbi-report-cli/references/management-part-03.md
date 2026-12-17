# powerbi-report-cli management mode -- Power BI Report Items in Fabric - Part 3

Continuation of `management.md`. Open directly from skill reference index.

## Must/Prefer/Avoid

### MUST

- **ALL PBIR content MUST go through the `authoring` mode** — top rule. New or existing, every PBIR file (`definition.pbir`, `report.json`, `version.json`, `pages.json`, page configs, visuals, filters, formatting, themes, expressions) via `authoring` mode guidance + CLI validation. Never PBIR JSON from memory/guesswork — not even "simple" `definition.pbir` or `version.json`. This mode = transport only (download, encode, upload).
- **Always pass `--resource "https://api.fabric.microsoft.com"`** to `az rest` — else silent auth failures.
- **Always pass `?format=PBIR`** on `getDefinition` — else older reports return unsupported PBIR-Legacy.
- **Only work with PBIR format** — `"format": "PBIR-Legacy"` → stop, tell user unsupported.
- **Include ALL definition parts** in `updateDefinition` — modified + unmodified; API replaces whole definition, omitted parts deleted.
- **Base64-encode all part payloads** — every `payload` value.
- **Use `powerbi-report-author pack`/`unpack` for every base64 + directory-walk transport step** — `powerbi-report-author >= 0.3.0` hard req. Helpers only transport; never author PBIR. Fallback section = conceptual safety only, not executable non-CLI workflow.
- **Use `byConnection`** in `definition.pbir` for Fabric API — `byPath` = local/Git only.
- **Poll LRO to completion** — `Create`, `getDefinition`, `updateDefinition` return `202 Accepted`; poll to terminal state.
- **Always use `--verbose` on LRO operations** — `az rest` hides headers; w/o it `x-ms-operation-id` lost, unrecoverable.
- **Clean up temporary files** — delete temp dirs/files (decoded definitions, payloads) after op (large, accumulate).
- **Verify semantic-model bindings after the target model is resolved** — target
  known (fresh deploy via semantic-model authoring skill, or existing workspace
  model) → download deployed TMDL **once** → compact inventory of table,
  column, measure names. Diff all PBIR bindings (`Entity`, `queryRef`,
  `nativeQueryRef`, filter `Source`/`Entity`) against it. **Both** branches:
  hand-off deploy may rename/transform → diff mandatory. No extra modeling-MCP
  connect or separate enumeration when TMDL complete + parseable; granular live
  inspection only if TMDL retrieval fails or diff finds ambiguous/missing
  binding. Names differ, structure equivalent (same columns/measures) → remap
  table-qualified bindings via `authoring` mode. Not equivalent → prompt user
  first: list mismatched tables/columns/measures, ask whether to proceed.
- **Local edits stay local by default** — changes to local `.pbip` → local files
  only. Never publish/overwrite remote w/o explicit permission; publish only
  when current request explicitly says publish, upload, push, or deploy. Never
  infer from approval of design, edits, validation, screenshots, preview, or
  earlier publish. Absent/ambiguous/unsure → keep local: no pack, no remote
  write, don't ask to publish. E.g. modify against service host → local
  changes + validate + preview; publish only if user later asks. Even w/
  publish request, no `updateDefinition` until user confirms overwrite of
  existing remote report. **When the user does request publishing a local
  `.pbip`**, follow **Publishing a local .pbip** in `management-part-04.md`:
  (a) confirm target workspace once up front, (b) prompt
  publish-the-local-model vs. connect-to-an-existing-workspace-model, (c)
  publish-model branch: check semantic-model authoring skill available, degrade
  gracefully if not, (d) confirm create-new vs. update-existing report.

### PREFER

- **Soft delete** over hard delete — recoverable.
- **`az rest` with JMESPath `--query`** for filtering — no extra tools.
- **File-based pack/unpack handoff** when pipe encoding uncertain — `az rest --output-file payload.json` (sync 200 or terminal LRO result body) → `unpack --input payload.json`; `pack --raw --out body.json` → `az rest --body @body.json`.
- **One compact run-state record** — workspace/model/report names + IDs, local
  + downloaded definition paths, active LRO endpoints; reuse across turns
  unless user explicitly asks for fresh listing.

### AVOID

Inverse of MUST, kept for scanning:

- **Hand-writing or directly constructing PBIR JSON** — all PBIR content via `authoring` mode, no exceptions.
- **PBIR-Legacy format** — never create, read, update; modern PBIR only.
- **Sending only modified parts** in `updateDefinition` — missing parts deleted.
- **Using `byPath`** in `definition.pbir` for API payloads — local/Git only.
- **Hardcoded workspace/report IDs** — resolve via List APIs.
- **Skipping LRO polling** — always check for 202.
- **Omitting `?format=PBIR`** on `getDefinition` — may return unusable PBIR-Legacy.
- **Retrying a create POST after receiving 202** — duplicates; recovery: **Long-Running Operations (LRO)** in `management-part-02.md`.
- **Using jq/base64/find/PowerShell hand-walking instead of installing or upgrading `powerbi-report-author`** — fallback = conceptual safety reqs only, unsupported as workflow.
