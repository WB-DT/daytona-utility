# Hypotheses

1. **Additive portal-style display (selected)** — extend `REVIEW_SELECTS` (with fallbacks), normalize portal codes/fields, render a scrollable portal-style KPI table + summary + attendance/extended ratings in the dialog, and derive team owner/department dropdowns from the loaded EmployeeInformation roster using existing `resolveScope`.
   - Upside: matches portal results without changing portal or schema, preserves demo/live behavior, works offline in demo.
   - Risk: extra fetch columns need fallback; 8-column table needs overflow and accessibility handling.
   - Falsifier: held-out cases fail, existing 129 checks regress, or axe/mobile failures appear.
2. **Summary-only display** — add attendance and KPI rating counts as text without the scorecard table.
   - Upside: smallest diff. Risk: "match and display those results properly" not met; users cannot see per-KPI results.
   - Falsifier: rubric requires per-KPI values/ratings/period banners.
3. **Reuse portal preview / iframe** — embed portal or its renderer inside reporting.
   - Upside: exact visual reuse. Risk: portal depends on its large bundle/sign-in and would break single-file CSP/local demo; heavy.
   - Falsifier: reporting app has no external script tags and must stay a single local file.
