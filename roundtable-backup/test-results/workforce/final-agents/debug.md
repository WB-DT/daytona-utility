# Debug pass — round-table tracker and Excel export

## Result

API and export checks pass; the Live Log window bug (keeping the 500 oldest chat updates) was fixed by Buffy and rechecked.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| DEBUG-01 | Medium | fixed | With more than 500 live updates, the exported Live Log sheet keeps the 500 oldest entries and leaves out the newest entries. |
