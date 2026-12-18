---
name: html-app-team
description: "Run a full development workflow for HTML apps inside a Desktop chat: plan, design, build, data, sign-in, security, serve at the right origin, performance, payload check, Playwright and regression tests, full end-user pass, fix loop, docs, a Playwright demo video and a detailed instruction deck (PPTX) with zoomed section tours, field lists, speaker notes and a preview, plus a completion email alert when asked. Use when the user asks to build, change, test or review a web app."
---

# HTML app team

Use this skill when the user asks to build, change, test or review an HTML app.
Do the stages in order. Do not skip a stage unless it does not apply, and say why.
Do one stage at a time as a batch of tool calls. Do not ask for permission at each stage; ask only when a fact is missing that you cannot find.

The named pass skills do the deep checks: `app-security-pass`, `app-perf-pass`, `app-regression-pass` and `app-horde-lead`. Call them at the stage that names them. Do not repeat their work by hand.

Keep answers short, in simple English. Report facts only: what you ran, what passed, what failed.

## Stage 0 — Intake
1. Read the project: `list_directory`, `glob` for `**/*.html`, `**/*.css`, `**/*.js`, `package.json`.
2. Read the files that matter. Use `read_files` with several paths at once.
3. Write down in one short paragraph: what the app is, what the user wants changed, and any hard limit (no backend, no new library, offline only).
4. If the app does not exist yet, ask two questions only: which pages, and which look. If the user asked for a test app, pick both answers yourself and say what you picked.
5. Shape check. Decide which kind of app this is, because Stages 5, 6, 6b, 7 and 7b depend on it:
   - **Small site**: several small files, no sign-in.
   - **Hosted single-file app**: one HTML file over 200 KB, or it has `redirectUri`, `meta name="act-build"`, `act-payload:` image sources, or many scripts from a SharePoint or GitHub Pages host. This is the common shape for the DT apps. Use the "hosted" path in Stages 4, 6, 6b, 7 and 7b.

## Stage 1 — Plan
Write `PLAN.md` in the project root. Keep it short:
- Goal in one sentence.
- Page and file list.
- The origin: the registered `redirectUri` for a hosted app, or `127.0.0.1:<port>` for a small site.
- Stage order with a checkbox per stage, including 5 (security), 6b (performance), 7 (tests), 7b (full end-user pass) and 9 (instruction deck).
- Test list: the user paths that Playwright must check. Mark each path "no sign-in" or "needs sign-in".
- Which pass skills apply: security, performance, regression, full end-user pass. Say "skip" and why for each one that does not.
- Smallest design choice already made for each open question.

Re-read `PLAN.md` at each stage start. Mark a checkbox when the stage passes.

## Stage 2 — Design and graphics
1. Pick a direction in one sentence: mood, two fonts, a small color set, one spacing scale.
2. Write the colors and spacing as CSS variables in one place.
3. Use `generate_image` only when the app needs a picture it cannot draw with CSS. Save the file in the project, not in a link.
4. Do not add a design system, dark mode or animation unless the user asked.

## Stage 3 — Build
1. Use plain HTML, CSS and JS unless the project already uses a framework. Then follow the project.
2. Put one page per file. Share CSS and JS in separate files. A hosted single-file app stays one file.
3. Give every control a label. Use real `button` and `a` elements. Keep keyboard use in mind.
4. Edit existing files before you make new ones.
5. Check at the end of this stage: one build or typecheck command, or `node --check` on each JS file if there is no build.

## Stage 4 — Data and sign-in
1. Read these four values from the app file before anything else, and write them in `PLAN.md`:
   - `redirectUri` — the only origin where sign-in can finish.
   - `authority` — the tenant.
   - `meta name="act-build"` — the build tag, if it is there.
   - the payload candidate list, if the app loads images from `act-payload:`.
2. Use a service through `gravity_index` only when a new app needs a database, auth, storage or email. Search before you pick. Do not pick from memory.
3. The registered origin is fixed. Do not change `redirectUri` to make a local test pass. To sign in on a local copy, the user must add `http://localhost:<port>` to the app registration in the portal. Ask for that; the agent cannot do it.
4. Put keys in an env file. Keep values out of the chat and commits. A client id and tenant id in a browser app are normal and are not secrets.

## Stage 5 — Security
1. Run `app-security-pass` when the app is a hosted single-file app, has sign-in, or the user asks for a review. It writes `security-report.md`.
2. For a small edit with no auth, use this short form instead and say so:
   - No secret or key in client code.
   - User input escaped before it goes into the page. Use `textContent`, not `innerHTML`.
   - Links that open in a new tab use `rel="noopener"`.
   - Form rules checked on the server side too, when there is a server.
   - No `eval`, no inline event handlers.
   - Any script that turns off a version or update gate is a finding. Say so.
3. Fix every Critical and High finding before Stage 6. Put Medium and Low in the fix loop. Say what you fixed in one line.
4. Do not paste a token, a password or a customer value in the report; mask it.

## Stage 6 — Serve
1. Pick the mode from Stage 0 and say which one you use.
2. **Live origin mode** (hosted app with a `redirectUri`): do not start a server. The app already lives at `redirectUri`. Build the page URL as `redirectUri + <file name>` and open it with `preview`. This is the only place sign-in works.
3. **Local mode** (small site, or a hosted app whose shell only is under test): start `python -m http.server <port> --bind 127.0.0.1` as a BACKGROUND command, 3000–5999. Read the log and fetch the page once with `curl -o /dev/null -w "%{http_code}"`. For a hosted app, say up front that sign-in and data calls will fail here, because the origin is not registered.
4. **Payload check** (any app with `act-payload:` images). The app fetches the first `ACT***_Email_Assets.payload.txt` that answers 200, beside the HTML:
   - For each candidate name in the app's order, send a HEAD request. Stop at the first 200.
   - Record the file name and its byte size.
   - Compare that size with the manifest total: the last asset `offset + length`.
   - None answers 200: images stay blank. Report it as a missing asset, not as an app bug.
   - Size differs from the manifest total: warn that images may be wrong. The app trusts offsets and does not check the `sha256`, so a small size change can shift every image after it.
5. **Prove it in the browser (hosted apps).** A 200 on the file is not proof. In the open page, run `await window.getActPayloadAsset('act-payload:act-email-asset-01')` and check that it returns a string starting with `data:image/` and that its length equals the manifest length for that asset. Also read `window.__actResolvedPayloadFile`. Report which file answered.
6. Use the `preview` feature to show the page to the user. Give the URL.
7. Report one line: build, origin, payload file, size vs manifest, and whether a real image came back.

## Stage 6b — Performance
1. Run this right after Stage 6, on the served app, with the same build and fixture as Stage 7.
2. Run `app-perf-pass` when the app file is over 500 KB, the user asks about speed, or this is a release pass. It writes `perf-report.md`. For a small site, skip it and say so.
3. Budgets: LCP 2.5 s, INP 200 ms, DOM 3,000 nodes, page JS 2 MB.
4. Measure before and after a speed change on the same machine. Do not claim a speedup without both numbers.
5. A budget miss is a finding, not a note.

## Stage 7 — Playwright test
1. `npx playwright --version` gives the CLI, but not the test package. Once per machine, run in the project:
   `npm install --no-save --no-package-lock @playwright/test@<the version from step 1>`
   then `npx playwright install chromium`.
   `--no-save` keeps `package.json` clean. If the run says `Cannot find module '@playwright/test'`, this step is missing.
2. Write two spec files, from the test list in `PLAN.md`:
   - `tests/shell.spec.js` — paths that need no sign-in.
   - `tests/live.spec.js` — paths that need sign-in and live data.
   When the user wants tests that can run again, or this is a release pass, also run `app-regression-pass`. It adds `tests/smoke.spec.js` and `tests/flows.spec.js` with fixture stubs, so those tests need no sign-in. Keep the shell and live specs for the live origin.
3. Every spec starts with `const { test, expect } = require("@playwright/test");` and reads the base URL from `process.env.APP_URL`.
4. For a hosted app, the shell specs start with the origin check. Read `redirectUri` from the app file, then assert `expect(new URL(page.url()).origin).toBe(expectedOrigin)`. If the origin is different, skip and say why. A test on another origin can pass while the real app is broken.
5. Sign-in: never type real credentials in a spec, and never store a password.
   - Make one session file by hand once: `npx playwright open --save-storage=session.json <redirectUri>`, sign in, close.
   - Point the Playwright config `use.storageState` at that file.
   - No session file: `test.skip` the live specs with the reason "no saved session". Do not fail them.
6. Default shell checks for the hosted single-file apps:
   - The page loads, and there are no uncaught errors or unhandled rejections.
   - The build tag is present, and the update gate behaves as designed, not silently removed.
   - A payload image loads: one `img` with a `data:image/` source has `naturalWidth > 0`.
7. Known console noise in this app family. Do not fail a test on it:
   - One CSP error per visible `act-payload:` image, when `img-src` has no `act-payload:`. The loader swaps the source to `data:`, which the CSP allows. Fail only if a visible image is never drawn.
   - `ERR_BLOCKED_BY_ORB` on the long `wbmasonco-my.sharepoint.com` script names. Those are HTML answers, not scripts. Report them as a count; they are a host problem, not a test failure.
8. Run headless: `npx playwright test --reporter=line`. With no session, run the shell spec and the regression suite only.
9. For each failure, read the error, not the screenshot caption. Fix the app, not the test, unless the test is wrong.
10. Do not weaken a check or delete a test to make it pass. Do not edit `redirectUri` to make a test pass.

## Stage 7b — Full end-user pass
1. Run `app-horde-lead` when this is a release pass, when the app is a hosted single-file app, or when the user asks for a full pass, a bug hunt or a UX review. It runs the persona skills and writes `TEST-REPORT.md`.
2. Give it the fixture, the origin and the sign-in state. Work read-only unless the user agreed to writes.
3. Keep security and performance findings in their own reports. Merge only bugs, UI and UX into `TEST-REPORT.md`.
4. Skip this stage when the app is a small site with a handful of screens and no sign-in, when the change is a one-line fix, or on a dry run. Say that you skipped it and why.

## Stage 8 — Fix loop
1. Start from `TEST-REPORT.md` when Stage 7b ran; otherwise use the failing specs.
2. Run only the failing spec after each fix: `npx playwright test tests/<file>.spec.js --reporter=line`.
3. Stop when the live set passes. Run it once more to prove it is stable.
4. Give each fixed flow a named test through `app-regression-pass`. That suite runs twice from the fixture. A flake is a finding, not a retry.
5. If a failure needs a decision from the user, stop and ask.

## Stage 9 — Docs, demo video and instruction deck
1. Write `README.md`: what the app does, the origin it must run at, how to run it, the payload file it needs, how to test it, and the env var names. Link the security, performance and regression reports.
2. **Demo video and instruction deck (the default end of the loop, once the app passes).** Build both from the running app, not from mockups. The process follows PPT Master (MIT, https://github.com/hugohe3/ppt-master): a design spec, one visual baseline, speaker notes, a preview before export, a check after it.
   - Copy `guide_deck.mjs`, `finish_guide.py`, and `build_guide_pptx.py` from this skill's resources into the project's `tools/` folder.
   - Write `guide.json`: `app`, `build`, `title`, `subtitle`, `slug`, `url`, `out`, `fixture` (`act` for the DT apps, `none` for a clean page), `theme` (`bg`, `ink`, `muted`, `accent`, `accentSoft`, `font`), `reset` (actions that return to the full list), `steps` (the walkthrough) and `sections` (the detailed tour).
   - A step has `title`, `text`, and any action: `click`, `fill`, `press`, `eval`, `waitFor`, `waitText`, `waitValue`, `waitMs`, `highlight`. The section `open` list uses the same actions.
   - A section has `title`, `text`, `selector` (the area to highlight), `fields` (a list of `name` and `note`), optional `zoomSelector` (the area to crop, e.g. the dialog inside a modal), `open` actions, a `close` selector, `before: "steps"` for a modal that shows on load, and `pad`.
   - A section must be a true zoom, not the whole screen. For a modal, crop the visible dialog (`.modal-content` or `.outlook-modal`), not the dim overlay. Cover the main screen in tight crops: header, filter bar, list, detail header, quick copy, note box, account facts, action buttons, history toolbar, history feed, scheduler, and the bottom action row. Add a section for each modal in scope.
   - Do not ship an empty panel. If the fixture has no data for a panel (for example Alternate Addresses), crop to the part with real data or drop that section.
   - Serve the app on the fixture (Stage 6), then run `node tools/guide_deck.mjs`. It writes one screenshot per step, a full and a zoomed screenshot per section, `steps.json`, `sections.json` and `demo.webm` (1500×950, the same steps). It also removes old step and section images before capture. Set `VIDEO=0` to skip the video.
   - Run `python tools/finish_guide.py guide/steps.json`. It converts `demo.webm` to `demo.mp4`, builds the detailed deck and preview, and mirrors the deck to the short name. The deck has a title slide, one slide per step, one slide per section with the zoom and the field list, and a closing slide. If `python-pptx` is missing: `python -m pip install python-pptx`. If `imageio-ffmpeg` is missing: `python -m pip install imageio-ffmpeg`.
   - Open `guide/preview.html` and read the pages. Check the PPTX: every step and section slide has a picture, text and notes; every section has a zoom and at least one field; the text matches the image, including the count and the visible state of the control. For each section, check the zoom shows the named control, not a dim overlay or an empty panel. Check the video plays and shows the same steps.
   - Give the file paths.
3. If the user asked for slides only: make a shorter deck script and run it. Give the file path.
4. If the user asked for instructions only: give a numbered list of slide titles and the point of each slide. Do not build the deck.

## Stage 10 — Close
1. Mark the checkboxes in `PLAN.md`.
2. Stop the server if the user does not need it. Say if it is still running.
3. Completion alert (only if the user asked, or a standing rule says so): use the `outlook-alerts` skill. Send one short email with the result, the file paths, what passed and what failed. Never include a secret. A 202 is success.
4. Final message: what changed, what you checked, the origin, the payload result, the security and performance result, the end-user pass result, the demo video and instruction deck result, what failed, what you could not check.

## Rules
- Do not spawn agents. Do the stages with your own tools.
- Do not add pages, sign-in, a database, tests, docs or a deploy that the user did not ask for.
- Run the security, performance and end-user passes when their stage says so, not on every small edit. Do not run every screen size unless the user asks.
- Keep files in the project folder. Put temp files in the system temp folder and delete them.
- Say plainly which stages you skipped and why.
- The instruction deck must show real fixture data. Do not ship a deck with an empty state or a mockup.
- Send an email only when the user asked for an alert or a message. One alert per run. Use the `outlook-alerts` skill.
- Before you call a skill change done, read its `CARD.md`, run the eval case, and write the result there.
  A failed eval blocks the release, not the skill edit: put the finding in `TEST-REPORT.md` and `FIX-ORDER.md`, and keep the gate at FAIL.
- When the user says "dry run", read and probe only. Write no files, start no server, run no tests.
