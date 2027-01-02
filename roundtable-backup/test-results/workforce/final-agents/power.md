# Power pass — keyboard use and speed

## Result

Keyboard logging, editing, month changes, project switching, and exports work; the fast close-then-reopen save failure and the skip-link focus issue were fixed by Buffy and rechecked with a browser script.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| P-01 | Medium | fixed | Reopening the day dialog right after closing it makes Save and Enter do nothing. |
| P-02 | Low | fixed | The "Skip to table talk" link sets the hash but leaves keyboard focus on BODY. |
