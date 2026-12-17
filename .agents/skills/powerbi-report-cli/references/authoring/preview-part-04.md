# Report Preview - Part 4

## Contents

- [Semantic-model reload workflow](#semantic-model-reload-workflow)

Continuation of `preview.md`. Open directly from skill reference index.

## Semantic-model reload workflow

File reload ≠ live-model processing; separate ops. `--reload-with-model` loads report + TMDL definitions into Desktop. Success ≠ calculated objects ready, import data refreshed, or visuals showing current vals.

Choose by what changed:

| Change | Desktop operation | Required model processing |
|---|---|---|
| PBIR only | `--reload` | None |
| TMDL metadata, measure, relationship, calculated column/table, other calculated field | `--reload-with-model` | Power BI Modeling MCP `RefreshWithXMLA` w/ `refreshType: Calculate` |
| New/changed imported source column, M expression, import partition, import table | `--reload-with-model` | Targeted `RefreshWithXMLA` w/ `refreshType: Full` on each affected table/partition |
| New/changed field in non-Import storage mode | `--reload-with-model` | Semantic-model workflow for that storage mode; don't apply Import `Full` rule by default |
| Source-data refresh, no TMDL edit | No report reload | Targeted `RefreshWithXMLA` w/ `refreshType: Full` |

TMDL edit:

1. Finish + validate all PBIR and TMDL edits before changing live model.
2. Desktop `--status` safety preflight. Continue only when `details.hasUnsavedChanges` = explicit boolean `false`.
3. Run `powerbi-report-author preview "<folder>" --host desktop
   --reload-with-model` once. Fails → terminal failure rule in `preview.md`; never process model that didn't load.
4. Run processing action from table via semantic-model authoring workflow or Power BI Modeling MCP. Prefer targeted `Full` over model-wide `Full`.
5. Reload + model processing serially; wait for each to finish before next.
6. Verify expected model vals w/ DAX query, then capture + review every affected report page.

Model processing can set `details.hasUnsavedChanges` to `true`. Screenshots may still verify that live state, but no further Desktop reload. More file edits needed → ask user to save or discard live Desktop changes first. Never claim updated model valid from reload success alone.
