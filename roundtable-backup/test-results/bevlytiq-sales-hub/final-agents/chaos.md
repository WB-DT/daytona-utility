# Chaos pass — BevLytiq Sales Hub

## Result

5 of 6 checks passed. 1 Low finding open.

## Checks

6 checks run: reload mid-edit, signed-out view, empty search, large data stub, write failure path from suite, console errors.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| C-01 | Low | open | Text typed in a deal Notes box is lost when the page reloads before the field loses focus. Other fields save on blur; the Notes card has no save hint or unsaved warning. |

## What I tried

Opened NYC Health + Hospitals, typed "Unsaved probe note before reload" in the Notes box, and reloaded the page without leaving the field. After the reload the Notes box was empty (the text was lost). The existing suite covers the related recovery paths: stale-copy offline edit, queued write after write failure, large-workspace offline overlay and incremental refresh all passed (55/55). Signed-out mode showed the empty workspace with no sample data and no console errors. Evidence: _screenshots/horde-2027-01-02/bev-probe.json.
