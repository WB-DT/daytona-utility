# Card: html-app-team

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Build, change, test or review an HTML app.
- Inputs: Project files, `PLAN.md`, app origin, test data.
- Output: `PLAN.md`, `README.md`, reports, passing tests, a demo video (WebM), an instruction deck (PPTX) with steps, zoomed section tours, field lists, speaker notes and a preview, and a completion alert email when the user asks for one.
- Proof: Each stage run is named; build or typecheck passes; skipped stages have a reason; the alert result is read.
- Limits: No deploy, no new library, no sign-in change without the user. One alert per run.
- Failures that count: a passed stage with no evidence, a build or typecheck that fails, a stage skipped with no reason, an eval card left at "not run", a deck step or section whose text does not match its image, a section zoom that shows a dim overlay or an empty panel, an alert sent without a clear request or with a secret in it.

## Eval

- Case: Run stages 0 to 3 on a small new app; check that `PLAN.md`, the page and one build exist.
- Pass rule: The build passes and every stage is marked run or skipped with a reason.
- Result: pass on 2026-12-10: PLAN.md present, index.html present, node --check app.js clean.

## Eval — instruction deck and video

- Case: Build the deck and the video for the ACT app from `guide.json` (7 steps, 15 sections, fixture data); check the slides, the zooms, the field lists, the notes, the preview and the video.
- Pass rule: One title slide, one slide per step, one slide per section with a zoom and a field list, and a closing slide; every step and section slide has a picture, text and notes; every section zoom shows the named control, not the dim overlay or an empty panel; every section has at least one field; the preview uses the same theme; the video plays at 1500×950; the text matches the image, including the count and the visible state of the control.
- Result: pass on 2026-12-11: `guide/act-guide.pptx`, 24 slides (7 steps, 15 sections), 3.2 MB, notes on all 22 step and section slides, `guide/preview.html`, `guide/demo.webm` 25.1 s, 8.0 MB at 1500×950. The tour covers the filter bar after reset, location and decision maker, history toolbar and feed, follow-up scheduler, bottom actions, email modal and close modal. Every section has a tight zoom. The empty Alternate Addresses panel is not in the tour. The generator removes old step and section images before capture. The email modal shows a real draft. The close modal shows the reason fields.

## Eval — completion alert

- Case: at the end of a run with an alert request, send one email with the result and the file paths.
- Pass rule: the send returns 202 or success; the body has the result, the files, what passed and what failed; no secret.
- Result: pass on 2026-12-10: the completion alert for this run was sent and accepted through the `outlook-alerts` skill.
