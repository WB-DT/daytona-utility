# Comparison matrix — Portal-aligned Reporting changes

| Criterion | E1 period fix only | E2 period fix + Portal fields | E3 E2 + new approval status |
| --- | --- | --- | --- |
| Period banners match Portal preview/DOCX | Yes | Yes | Yes |
| EOM/EOQ feedback visible in Reporting | No (empty comments) | Yes | Yes |
| Annual feedback (action plan, employee voice) | Partial (comments only) | Yes | Yes |
| Portal context (job title, department, manager, senior manager, approval status) | No | Yes | Yes |
| Existing status filter contract stays `Completed` / `Follow-up` | Yes | Yes | No (adds third value) |
| CSV header contract unchanged | Yes | Yes (narrative in Comments fallback) | Yes |
| Dataverse 400 fallback path preserved | Yes | Yes (ordered selects; base fields in every select) | Yes |
| XSS/escaping risk | Low | Low (all via `esc`) | Low |
| Diff size / test surface | Small | Medium, focused in Reporting | Medium-large |
| Existing 139 checks + 15 held-out compatibility | Yes (regex only) | Expected yes; verify | Risk of status-filter break |

**Ranking**: E2 first, E1 second, E3 last.

**Contradictions / limits**: The stored Portal KPI JSON still has no previous-month rating, so Reporting's Last month row shows values without rating codes unless a previous rating exists. That needs a Portal change later and is out of scope.

**Next phase**: Decide.
