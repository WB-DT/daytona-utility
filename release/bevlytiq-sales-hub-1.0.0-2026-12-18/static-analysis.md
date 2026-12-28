# Static analysis — BevLytiq_Sales_Hub.html

Adapted from the static-analysis approach in `trailofbits/skills` (Semgrep first, CodeQL only when taint flow needs it).

- File: `release/daytona-utility-main/BevLytiq_Sales_Hub.html`
- sha256: `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3` (196,885 bytes), publish-pass build (2026-12-28; round-4 build T5-T7 fixed 2026-12-27; review pass and flag-fix pass 2026-12-28; the publish pass changed only the `DV_REDIRECT` constant and the `new URL` comparison in `connOnRegisteredOrigin()` — no sink added, counts below re-checked unchanged; round-3 build was `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`, 195,018 bytes). Sink counts were re-run on this file with grep on 2026-12-28 (same counts) and agree with `security-report.md` (innerHTML 7, insertAdjacentHTML 1, outerHTML 0, document.write 0, eval 0, new Function 0, setTimeout 4 with function arguments). `build_app.py` re-run reproduces the same hash from `src/01-dataverse.js`, `02-normalize.js`, `03-sync.js`.
- Tool status: **Semgrep and CodeQL were not installed on this machine, so no SARIF run was made.** This is a manual grep + code-reading pass, not a Semgrep result.

## Sink counts

| Sink | Count | Detail |
|---|---|---|
| `innerHTML` | 7 | `#desk`, `#mob` render mounts; `#mstrip`; `modal()`; `toast()`; `palDraw()`; `dRender` mount. Every interpolated server/user value goes through `esc()`; numbers are coerced with `Number`/`r2`/`parseInt`. |
| `insertAdjacentHTML` | 1 | Fixed constant button string in `ACT.export` (original code). |
| `outerHTML` | 0 | |
| `document.write` | 0 | |
| `eval` | 0 | |
| `new Function` | 0 | |
| `setTimeout(string)` | 0 | 4 `setTimeout` calls in the file, all with function arguments. |
| `javascript:` URLs | 0 | |
| `target="_blank"` | 0 | |

## Manual review of new engine code (src/01..03, injected before the state block)

- `connectionModal`, `tableRow`, `banner`, `syncPill`: every server value (`info.logical`, `info.entitySet`, `info.error`, warning text, identity name/email, last error, outbox label) is wrapped in `esc()`.
- `innerHTML` is never called from the engine directly.
- `localStorage` reads are wrapped in `try/catch` and shape-checked (`Array.isArray`, object check, version check on the live cache).
- `fetch` calls only go to `DV_API` (fixed origin) or the fixed MSAL CDN. `nextLink` is resolved against `DV_API` and rejected if the origin differs.
- No dynamic code construction from table or payload values. Table/column names are used only to build OData URLs with `encodeURIComponent` on the entity set and fixed record ids.

## Dropped candidate hits
- `toast()` builds HTML with `esc(msg)` and an optional fixed `<button id="t-undo">Undo</button>` — no user-controlled markup.
- `codeModal()` uses `esc(txt)` inside `<pre>`.
- Existing render functions (`dRender`, `mRender`, `timeline`, `bsaHtml`) were reviewed for the fields that now come from Dataverse (`o.f.*`, `o.notes`, history text, task titles, lost notes, account names): all use `esc()`. `o.id` in `id="..."` attributes uses `esc()`.
- `openDeal`/`sort` numeric values (`calc().mrr`, `qty`, `price`) can only come from coerced numbers after `sanitizeOpp`.

## Round-3 edits reviewed (no SARIF, manual only)
- Mobile avatar `aria-label` now interpolates `initials(U.me)` inside the attribute; the value is `esc()`-escaped.
- Heading changes: mobile top-bar title `<h1>`, Today greeting `<h2>`, 21 card `<h3>` tags gain `aria-level="2"`, mobile `<div class="mbody">` becomes `<main class="mbody">`; CSS selectors accept `h1`/`h2`. No new HTML injection.
- `ACT.savePr` clamps `unitPrice` and `minMonthly` with `r2(Math.max(0, +get(...) || 0))`.
- Dialog keydown handler: Enter on a single-line `.dlg` input calls `.click()` on the existing primary button when the key target is not a button. No HTML string built, no dynamic code.
- Counts after the edits: `innerHTML` 7, `insertAdjacentHTML` 1, `outerHTML` 0, `document.write` 0, `eval` 0, `new Function` 0, `setTimeout` 4 (function args). Inline event handlers (`on*=`) in static markup: 0.

## Round-4 edits reviewed (no SARIF, manual only)
- `syncPill()`: the label text and `aria-label` come from `connStatusLabel()` (fixed literals: "Demo data", "Dataverse live", ...), wrapped in `esc()` inside the button; the title is fixed text (demo branch: long sample-data title; other states: "Data connection"). Review pass 2026-12-28: the demo branch uses `esc(st)` for text and aria-label (no repeated literals). No new sink; counts after the edits: `innerHTML` 7, `insertAdjacentHTML` 1, `outerHTML` 0, `document.write` 0, `eval` 0, `new Function` 0, `setTimeout` 4 (function args). Inline event handlers in static markup: 0.
- Touch-target rules are CSS only (`#mob` rules, `@media (max-width:600px){#modal ...}` for chips, `input.in`/`select.in` and buttons); the inline `style="border:0"` on the phone avatar button was removed. No HTML injection, URL or network call added.

No confirmed XSS sink reachable from server, URL or form input.
