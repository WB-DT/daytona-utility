# Report Preview - Part 3

Continuation of `preview.md`. Open directly from skill reference index.

## Screenshot artifact lifecycle

Applies to mandatory authoring validation screenshots + explicitly retained screenshot output, Desktop and service:

1. Classify any screenshot location in initial request by intent:
   - Supplied for **temporary validation** → temp parent.
   - Supplied w/ save/export/keep/retain intent → **retained output destination**, not validation parent. Never delete it or files written there. Task also req mandatory validation → keep retained output separate from temp validation child.
2. Mandatory validation → resolve Windows local app-data folder via `[Environment]::GetFolderPath('LocalApplicationData')`; default temp parent = `<LocalApplicationData>\Power BI Report Authoring\Screenshots`. Do not hard-code `C:\Users\<user>\AppData\Local` (profile may be on another local drive). User explicitly identified temp-validation parent in step 1 → use it instead. Don't ask user for location or permission to use default parent.
3. User-supplied temp parent or retained destination inside PBIP project, `.Report` / `.SemanticModel` dir, Git worktree, or known cloud-synced dir:
   1. Explain screenshots may expose report data + could be committed, uploaded, or synced.
   2. Recommend local external dir.
   3. Continue w/ supplied location only after explicit confirmation.
4. Mandatory validation only: record resolved absolute temp parent, but don't create parent or validation child yet. Finish CLI capability, host availability, status, open/attach, reload, other readiness checks first. Failure before child creation → nothing workflow-owned to clean up.
5. Immediately before first mandatory-validation screenshot command: create temp parent if missing, then `<parent>\validation-<report-name>-<UTC-timestamp>-<UUID>`. Sanitize `<report-name>` for file system, full untruncated UUID, record exact absolute child path as `<validation-screenshot-dir>`. Never capture directly into shared parent.
6. Reuse same child for every capture + retry across full edit -> validate -> preview -> screenshot -> review loop.
7. Review screenshot files directly from recorded child.
8. Once child exists, cleanup = `finally` action. After final review, and before every handled success, failure, blocked exit, or abandonment: verify deletion target = exact recorded child, delete recursively — even if capture failed + wrote no PNG. Never leave child because CLI unsupported, bridge/host unavailable, reload/capture failed, or review couldn't continue. Never delete selected parent, pre-existing files, sibling dirs from earlier/concurrent workflows, PBIP project, or any broader path. Keep selected parent even if empty.
9. Failed deletion → retry once. Still fails → report exact remaining path, require manual cleanup. Don't claim cleanup after abrupt host/agent termination that prevented this step.

Never auto-delete screenshot user requested w/ save/export/keep/retain intent at final file/dir path. Keep retained output separate from workflow-owned mandatory-validation child. Standalone retained-screenshot request → same readiness checks, create retained destination only immediately before capture, write there directly, review requested output, skip temp-child cleanup (output belongs to user).
