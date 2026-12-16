# Card: app-horde-fixtures

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Inputs: Workbook, CSV or export; the fields the app reads.
- Output: `mock-data.json`.
- Proof: Shape matches the app; all names are fake; a checker passes.
- Limits: No real customer data in the file or a report.
- Failures that count: a field the app reads that is missing, a real name, email, phone or account number, a section count that disagrees with `meta`.

## Eval

- Case: Build a fixture from an export; run the field check and the leak check.
- Pass rule: No missing field, no real value, and the counts agree.
- Result: pass on 2026-12-10: 41 accounts across 7 entity sets, both checks pass.
