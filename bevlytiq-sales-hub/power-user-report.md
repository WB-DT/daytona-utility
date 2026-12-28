# Power-user report — BevLytiq Sales Hub

Persona: power user (`app-horde-power`). Round-4 build (T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28): `1.0.0-dataverse-2026-12-18`, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` (196,824 bytes). Round-3 build (findings below were recorded there, 2026-12-18): sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3` (195,018 bytes). Run: local static server, headless Chromium, 1440 x 900 (plus 390 x 844 for touch keyboard), demo mode, fictional sample data. Date: 2026-12-18 (round 3); 2026-12-27 (round 4).

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| PU-1 | UX | Low | Dialog submit | Press `n` (or New opportunity), type an account name, press Enter. Then Add task, type a title, press Enter. | Enter runs the dialog's primary action | Before this round the dialog stayed open; the user had to Tab to Create/Add task or click it. | Probe: modal class stayed `on` after Enter. **Fixed:** Enter in a single-line dialog field now clicks the dialog's enabled primary action (palette Enter handling unchanged; textareas and checkboxes excluded). New test: `keyboard: Enter in a single-line dialog field runs the primary action`. |
| PU-2 | UX | Low | Notes save | Open deal NYC Health + Hospitals, type in Notes, reload before leaving the field | Note saved, or a warning that it is unsaved | Typed text is lost; fields save when the user leaves them. The Quote tab says "Changes save as you leave each field", the Notes card has no hint or warning. | Probe: typed text absent after reload. **Later suggestion (T9); not fixed.** |
| PU-3 | UX | Low | Browser history | Open Pipeline or a deal and press the browser Back button | Return to the previous in-app view | Back leaves the app (about:blank). The in-app Back button returns to the list. | Probe after opening a deal: URL left the app. **Later/design (T10); not fixed.** |
| PU-4 | UX | Low | Export format | Export data | (observation) | Export downloads a JSON backup (11 deals, 8 tasks, computed totals) and offers Copy; there is no CSV/PDF export. | Probe download parsed as valid JSON, file `BevLytiq_Sales_Hub_backup_2026-12-18.json`. **Later suggestion (T13).** |

## What passed
- **Shortcuts:** `/` opens the command palette with focus in `#pal-q`; typing "sign" offers "Sign in to Dataverse" (Action); Escape closes and returns focus; `n` opens New opportunity with focus in the Account name field; digits 1-5 open Today, Pipeline, Accounts, Approvals and Price book; Ctrl+K opens the palette (also on a 390 px phone).
- **Keyboard walk:** 50 unique desktop tab stops and 26 unique mobile stops; every stop has a visible focus outline (computed `solid 2px`). Dialog Tab wrapping and Escape focus return were verified on Settings, Data connection and New opportunity. Arrow keys move in the palette.
- **Task flow:** Add task by click + fill + click took about 0.16 s; Mark done shows an Undo toast and Undo restores the task (8 open -> 7 -> 8 on Today).
- **Export/import:** Download produced valid JSON; Import -> Merge reported "Imported 11 deals and 8 tasks"; invalid JSON shows "That is not valid JSON" and stays in the dialog; Escape cancels.
- **Search/filter:** Pipeline search "Pinpoint" on the board returns 0 deals because that deal is Closed-Won and "Show won and lost" is off (search + closed filter work as designed); clearing the box returns the 7 open deals; the List view shows "No deals match." for an empty search.
- **Edit + reload:** Editing Notes and leaving the field, then reloading, keeps the note.
- **Console:** no page errors or console errors during any power pass.

## Not tried
- Bulk select / bulk edit: the app has no multi-select by design, so there is nothing to test.
- Drag-and-drop speed on the board (pointer only; the same stage changes are available as buttons on the deal page).
- Slow network / live API timing (stubbed locally; see live-test notes in `TEST-REPORT.md`).

## The three changes that would save the most time
1. PU-1: Enter submits single-line dialog forms (fixed in this round).
2. PU-2: save Notes as the user types (or warn before leaving an unsaved field).
3. PU-4: export the current pipeline list as CSV in addition to the JSON backup.
