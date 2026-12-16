# Plan: docx reader, ACT process pass, cleanup

Goal: add a reusable .docx reader to the HTML work in this repo, run the ACT circular process from start to finish, and remove old unused files.

## Files

- `docx/docx-parse.js` — browser parser: ZIP + OOXML, paragraphs, runs, original text, tables including nested tables, comments, tracked changes, links.
- `docx/index.html`, `docx/demo.css`, `docx/demo.js` — the reader demo.
- `docx/README.md` — how to add the parser to another HTML page, limits, test steps.
- `tools/make_docx_fixture.py` — writes `tests/fixtures/sample.docx` from plain OOXML.
- `tools/docx_crosscheck.py` — optional check with `pablospe/docx-editor`.
- `tests/fixtures/generated.docx` — a full package made by python-docx.
- `tests/docx-parse.spec.js` — browser tests.
- `tools/circular_walkthrough.mjs` — full ACT process on fixture data, with screenshots.
- `README.md`, `PLAN.md` — this project, not the old packing list.

## Stages

- [x] 0 Intake — the real app is `build/ACTPrerelease.html`; the root packing list was an old skill-test app. The linked `pablospe/docx-editor` is Python, so the HTML reader is a browser port of its paragraph/ref and text model.
- [x] 1 Plan — this file.
- [x] 2 Design — warm paper reader, same ink and accent family as the app. No external assets. Both demo screenshots read.
- [x] 3 Build — parser and demo. `node --check` passed on the parser, demo, test and walkthrough.
- [x] 4 Data — no service. The document stays in the page. Two files: hand-built sample and python-docx generated.
- [x] 5 Security — text only, `textContent`, no document HTML, link protocol allowlist, DTD refusal, ZIP and size caps. The test includes a `javascript:` link and confirms the page renders it as text.
- [x] 6 Serve — `python -m http.server 4413` at the repo root; `4411` in `build/` for ACT. Port 4412 was already used by another server.
- [x] 7 Test — 9/9 passed: seven ACT checks and two docx checks. Cross-check with `docx-editor` passed 7/7 checks.
- [x] 8 ACT process pass — 8/8 steps: list, No Notes, reset, search, detail, note save, email send, close account. The email and close went to the fixture only: three stub writes, no page errors, no real service. Screenshots read, including the list at 40 after the close.
- [x] 9 Docs — `docx/README.md` and root `README.md`, with the cross-check and the stub boundary.
- [x] 10 Cleanup — removed the packing list, four one-shot patch scripts, the stale skill-card script, the Playwright cache and the Python cache. Kept the performance baselines and evidence.
- [x] 11 Close — audit done. Fixed table-cell formatting, original text, nested tables, the real-file cross-check, the full walkthrough and the stale cleanup.

## Test list

1. A .docx loads in the page. Summary, heading, paragraphs and bold run show. Pass.
2. The table shows Item, Qty, Paper and 12. Pass.
3. The comment shows the author and text on the right paragraph. Pass.
4. A tracked insertion shows as inserted. A deleted word is absent from the document and plain text, and present in the original text and tracked-changes list. Pass.
5. The external link keeps its href. A `javascript:` link is not clickable. Pass.
6. A nested table and a formatted, inserted cell show inside the parent table. Pass.
7. A full python-docx package parses: heading, bold run and table. Pass.
8. No page error. Pass.
9. ACT: 41 records load; No Notes shows 4; reset shows 41; Granite search narrows; one card opens. Pass.
10. ACT: a phone-call note saves and the box clears. Pass.
11. ACT: the email opens and sends against the stub; the close dialog closes the account against the stub. Pass.
12. No real Dataverse or Graph call: the fixture answers every Microsoft host. Three stub writes.

## Cross-check

`python tools/docx_crosscheck.py` opens both fixtures with `pablospe/docx-editor` 0.9.0. Result in `test-results/docx-crosscheck.json`:

- sample: 11 paragraphs, 3 revisions, deleted text hidden.
- generated: 7 paragraphs, 0 revisions, heading, paragraph and table visible.
- 7/7 checks pass.

## ACT process observations

The walkthrough passed, but the page still shows open findings from `TEST-REPORT.md`:

- Two email payload images are blocked by CSP (`act-email-asset-10`, `act-email-asset-11`; F2). The email window showed one broken image.
- The account header shows the bare word `true` after the address (F4).
- The list header says 30 of 41 while VIEW says 41 (F5/F6).
- Selecting an account starts a Masonville call that ends with no sales-call GUID (F3).
- Some external resources answer 404. They are blocked by the fixture and do not stop the process.

These are not changes from this work. The app files were not edited.

## Cleanup

Removed:
- `index.html`, `app.js`, `styles.css` — the old packing-list test app; no other file referenced it.
- `tools/patch_act.py`, `tools/patch_act2.py`, `tools/patch_perf.py`, `tools/split_inline.py` — one-shot scripts that already ran and refuse a second run.
- `tools/make_skill_cards.py` — stale script; it still described the deleted packing list. All 16 cards are already inside the skills.
- `test-results-pw/` — Playwright cache, recreated by a run.
- `tools/__pycache__/` — generated Python cache.
- `test-results/circular/07-close-dialog.png` — old name, replaced by `08-close-dialog.png`.

Kept:
- `build/ACTPrerelease.*-baseline.html` — cited by `perf-report.md`.
- `test-results/` — evidence for the reports, the docx checks and the walkthrough.
- `release/`, `guide/`, `skills/` — deliverables and the skill card index.
