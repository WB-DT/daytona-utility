# Debug pass — ACT + Manager Console

## Result

Runtime checks are clear: all 6 checks pass and all 5 debug findings are fixed, including the Manager account-switch race.

## Checks

6 of 6 checks passed.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| DEBUG-01 | High | fixed | ACT diagnostics export threw ReferenceError: PAYLOAD_FILES is not defined because the diagnostics block is a separate IIFE. |
| DEBUG-02 | Medium | fixed | Static act-payload: image URLs caused ERR_UNKNOWN_URL_SCHEME before hydration. |
| DEBUG-03 | Low | fixed | Smoke and Manager fixtures returned the wrong account detail row when the console expanded account information. |
| DEBUG-04 | High | fixed | Manager Console could show account 1001's history under Harbor Logistics / 1002 when the user switched accounts while the first activity re… |
| DEBUG-05 | Low | fixed | The Notify representative checkbox did not change the save payload, and the old help modal path (helpQueue, showHelpModal, modal markup/sty… |
