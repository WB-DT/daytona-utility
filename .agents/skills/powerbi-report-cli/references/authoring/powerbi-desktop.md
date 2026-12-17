# Power BI Desktop Preview Routing

## Contents

- [Canonical entry point](#canonical-entry-point)
- [Desktop operations](#desktop-operations)
- [Model-aware reload](#model-aware-reload)
- [Failures and diagnostics](#failures-and-diagnostics)

## Canonical entry point

Always route Desktop inspection via `powerbi-report-author preview`. Do not invoke/describe underlying `powerbi-desktop` bridge CLI directly, do not select Desktop PID, do not translate failed preview op into direct bridge command.

`preview.md` → host selection, op routing, safety gates, arg construction. `preview-part-02.md` → exact commands, lifecycle, status handling, errors. `preview-part-03.md` → screenshot artifacts.

## Desktop operations

`<folder>` = report folder or owning `.pbip`:

| Intent | Canonical command |
|---|---|
| Status | `powerbi-report-author preview "<folder>" --host desktop --status` |
| Open or attach | `powerbi-report-author preview "<folder>" --host desktop` |
| Reload PBIR | `powerbi-report-author preview "<folder>" --host desktop --reload` |
| Reload PBIR and model files | `powerbi-report-author preview "<folder>" --host desktop --reload-with-model` |
| Capture one page | `powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>\page.png" --page "<page-id>"` |
| Capture all pages | `powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>" --all-pages` |

Open/attach, `--reload`, `--reload-with-model` must pass unsaved-changes status preflight in `preview-part-02.md`. Screenshots = warm captures; must not be preceded by implicit status or reload op.

## Model-aware reload

TMDL / other semantic-model files changed → do not use plain `--reload`. Follow Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`): separates file loading from model processing, req appropriate Calculate or targeted Full refresh, verifies expected vals w/ DAX, then captures every affected report page.

## Failures and diagnostics

Structured result from `powerbi-report-author preview` = source of truth. Follow terminal + correction rules in `preview.md`; do not run direct bridge CLI, switch hosts, add PID selection, or replace requested op w/ another lifecycle op.
