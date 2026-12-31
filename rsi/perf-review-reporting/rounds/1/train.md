# Round 1 train step

Targeted data: `data/generated/round-1.jsonl` (6 cases, generated from baseline weakness clusters W1–W5 and checked against the held-out set for duplicates). The held-out set was never used for training or generation.

## Edits applied to the target

- **W1/W2**: portal review field selects with ordered fallbacks; KPI JSON parser/summarizer; portal-style KPI scorecard (period banners, header rows, values, arrows/codes, summary strip) in the review dialog; escaped KPI text; accessible scroll region.
- **W3**: rating normalization for `EE`/`ME`/`BE`, words and numbers; attendance pill/field; extended annual rating columns displayed; demo attendance/KPI data.
- **W4**: EmployeeInformation team owner and department dropdowns in demo and live; live team switch reloads reviews/actions; default persona/identity scope preserved.
- **W5**: CSV export appends portal columns; formula neutralization applied to every cell.
- **Replay**: full existing check suite (129 checks) plus 10 new checks; demo/live guardrail cases H13/H15.

## Rejected generated cases

None rejected after judge filtering; all 6 generated cases passed on the final app. Duplicate check performed against the 15 held-out cases.
