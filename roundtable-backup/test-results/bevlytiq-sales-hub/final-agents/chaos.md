# Chaos pass — BevLytiq Sales Hub

## Result

6 of 6 checks passed. No findings open.

## Checks

6 checks run: reload mid-edit, signed-out view, empty search, large data stub, write failure path from suite, console errors.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| C-01 | Low | fixed | Text typed in a deal Notes box is lost when the page reloads before the field loses focus. Other fields save on blur; the Notes card has no save hint or unsaved warning. |

## What I tried

Opened NYC Health + Hospitals, typed "Unsaved probe note before reload" in the Notes box, and reloaded the page without leaving the field. After the reload the Notes box was empty (the text was lost). The existing suite covers the related recovery paths: stale-copy offline edit, queued write after write failure, large-workspace offline overlay and incremental refresh all passed (55/55). Signed-out mode showed the empty workspace with no sample data and no console errors. Evidence: _screenshots/horde-2027-01-02/bev-probe.json.

Fixed 2027-01-01: Notes now save as each change is typed, not only on blur, and the Notes heading says "Saved automatically". A localStorage note draft keeps the text until Dataverse confirms the save; queued saves retry and the draft is cleared after success. Repeating the original probe (typed "Unsaved probe note before reload" in the Notes box and reloaded without leaving the field) kept the note in the box after reload and sent a PATCH with `cr714_notes` set to the typed text. Playwright suite 55/55 passed, including the offline and overlay recovery tests. Evidence: _screenshots/horde-2027-01-02/bev-fix-verify.json.
