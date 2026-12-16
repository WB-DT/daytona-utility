# ACT performance report — round 5

- Build: `6.10.26-act44-cache-hardening-1`, patched copy, sha256 `1500b1e3`. The deployed page is unchanged.
- Baseline for this round: `build/ACTPrerelease.cls-baseline.html`, the same build with the `#cls-reserve` block removed. Both files are in `build/`.
- Method: Chromium, cold cache, 3 runs each, median. One machine, one network.
- Run A: shell, real network, login screen. Run B: signed-in fixture, 41 records, all data hosts stubbed.
- Commands:
  - `TARGET=http://127.0.0.1:4411/<file> OUT=<dir> node tools/perf_round.mjs`
  - `MODE=load|open|journey TARGET=... OUT=... node tools/cwv_probe.mjs` (default `open`; `JOURNEY=1` still means `MODE=journey`)
  - `SHELL=1 TARGET=... OUT=... node tools/cwv_probe.mjs` for the login screen
  - `TARGET=... OUT=... node tools/profile_longtask.mjs`
- Evidence: `test-results/perf/` (fixed), `test-results/perf-cls-baseline/` and `perf-cls-baseline2/` (baseline), `test-results/cls-*/` (load, open, journey and shell runs), `test-results/cwv*/`, `test-results/profile*/`.

## Round 5: space reserved for the header, the filter bar and the grid

The header, the filter bar and the account grid moved the page at load and when a filter was applied. The cause was not the list. Two things grew after the first paint:

1. The header row wrapped to a second line when the user name, the clock and the stats numbers appeared. That pushed the filter bar and the grid down by 40 px.
2. The filter bar grew by 38 px when its legend row appeared, on every width. That pushed the grid down again.

Fix: one style block, `#cls-reserve`, after `</head>` in `build/ACTPrerelease.html`:

- `#header-session-area{min-width:25rem}`: the session area holds its width, so the header wraps to its final two rows at the first paint.
- `#welcome-message span{max-width:12ch;text-overflow:ellipsis}`: a long user name cannot widen the header again. Trade-off: a name longer than 12 characters is cut with an ellipsis. The full name is still in the profile card.
- `.stats-value{min-width:2.4ch;font-variant-numeric:tabular-nums}`: the numbers keep their width when they change from 0 to 41.
- `html #filter-bar-container{position:relative!important;padding-bottom:calc(.38rem + 38px)!important}` and `#filter-legend-container{position:absolute!important;...}`: the legend row is taken out of the flow and its height is reserved as padding. The bar height is then fixed at every width, not only at 1500 px.

### Measured effect: the bar and the grid do not move

Bar height and grid top, before and after a filter is applied and cleared:

| Width | Bar height (no filter / filter / reset) | Grid top (no filter / filter / reset) |
|---|---|---|
| 1500 px | 154 / 154 / 154 | 299 / 299 / 299 |
| 900 px | 187 / 187 / 187 | 383 / 383 / 383 |
| 390 px | 324 / 324 / 324 | 548 / 548 / 548 |

Before the fix, at 1500 px: bar 116 / 154 / 116 and grid 261 / 298 / 261. At 900 px: bar 149 / 187 / 149. At 390 px: bar 286 / 324 / 286.

The header also holds its height now: 120 px at the first paint and 120 px after the data arrives. Before, it was 80 px and then 120 px.

### CLS: the total did not change

| Build | CLS at load, 3 runs | CLS after the journey, 3 runs |
|---|---|---|
| Baseline (no reserve) | 0.447, 0.447, 0.447 | 0.536, 0.539, 0.536 |
| Baseline, second set | 0.855, 0.85, 0.447 | 0.944, 0.939, 0.536 |
| Fixed | 0.85, 0.446, 0.854 | 0.938, 0.534, 0.941 |

The grid and filter shifts were small (0.032 and 0.019 twice). They do not appear in the shift list of most runs, which suggests they landed before the first paint. That is an inference from their absence, not a direct measurement. Two larger shifts remain, and they are the same in both builds:

| Shift | Value | Node | When | Visible? |
|---|---|---|---|---|
| Loading screen resizes to full screen | 0.441 | `section.ma-future-loader` | about 250–410 ms | yes |
| App container appears (`display:none` to `flex`) | 0.408 | `#filter-bar-container`, `#header-session-area` | about 400–510 ms | no, the fixed loader covers it |
| Record detail panel changes | 0.037 | `#act-header-address`, `#acct-number-header` | when a record opens | yes |

The app-container shift is a race: it appears in 2 of 3 runs in the second baseline set and in the fixed build, and in 0 of 3 in the first baseline set, depending on when the session resolves relative to the first paint. This is why the CLS total moves between 0.45 and 0.94 with no code change.

The honest result: the grid and the filter bar no longer move, and the rect measurements prove it at three widths. The CLS number does not improve, because two other shifts are larger. See P7 and P8.

### Where the 0.9 comes from: the page start, not the scripted steps

`tools/cwv_probe.mjs` has a `MODE` switch, so the same fixture can be measured with no clicks, with one record open, and with the full scripted journey. 3 runs each, median:

| Mode | What runs | CLS |
|---|---|---|
| `SHELL=1` | login screen only | 0.441 (0.441, 0.441, 0.441) |
| `MODE=load` | app start, no clicks | 0.446 (0.451, 0.446, 0.446) |
| `MODE=open` | app start, one record opened | 0.849 (0.849, 0.849, 0.853) |
| `MODE=journey` | app start, filter, search, 10 records | 0.9 (0.497, 0.9, 0.901) |

The login screen alone shows 0.441: the loading screen grows from a small box to full screen before any app data arrives. So the largest part of the 0.9 is the page start, not the data load.

The app container reveal (0.408) is a race. It lands after the first paint in the open and journey runs, and before it in the load runs. That is why load is 0.446 and open is 0.849 with the same build.

The scripted filter and search steps add about 0.05, from the record detail panel changing (0.014 each). They do not cause the 0.9.

An earlier version of this section said the shell was 0. That was wrong: the probe skipped the observers when `SHELL=1`, so it could not see any shift. The probe now installs the observers for the shell too.

So: the 0.9 is the page start: loader 0.441 + app reveal 0.408 + steps about 0.05.

### Cost of the reserve

- The header is 120 px instead of 80 px, and the filter bar 154 px instead of 116 px at 1500 px. The list is 78 px shorter.
- A user name longer than 12 characters is cut with an ellipsis.

## P5 profile: the Acknowledge click

Two commands, both with a real Playwright click:

- `CLICK=1 TARGET=http://127.0.0.1:4411/ACTPrerelease.html OUT=test-results/profile-click-<n> node tools/profile_longtask.mjs` for the record click. 3 runs. Evidence: `test-results/profile-click-1..3/`.
- `TARGET=http://127.0.0.1:4411/ACTPrerelease.html OUT=test-results/profile-ack-<n> node tools/profile_ack.mjs` for the Acknowledge click. 3 runs. Evidence: `test-results/profile-ack-1..3/`.

The record click takes 64 ms (3 runs: 64, 64, 64): input delay 2–3 ms, processing 24–25 ms, presentation 36–38 ms. Inside the click (trace): FunctionCall 21–22 ms (the handler), Layout 7–8 ms, style 3.5 ms. After the click returns, `pop()` starts 9 ms later (CPU profile 15–18 ms). It copies the whole `#qb-notes-preview` HTML into `#ar-history-feed` with `innerHTML`, and `clean()` then removes nodes and rewrites two selects. `closest` 12–17 ms and `cardDateParts` 7–8 ms run in the same window. Then the browser renders: raster about 94 ms, layout 31–33, paint 20–22, style 15–17. The record opens in 56–64 ms, under the 200 ms budget.

The Acknowledge click is the slow interaction: 12 runs, 96–232 ms, median 152. The latest 3 profile runs are 152, 144 and 144 ms; the `perf_round.mjs` runs add 200, 232, 144 and 152, 184, 192 ms. The split has the same shape in all runs:

| Part | Time |
|---|---|
| Input delay | 2–3 ms |
| Processing | 1–2 ms |
| Presentation | 93–204 ms |

The handler is 1–2 ms: it sets `#new-intros-modal` to `display:none`. No app JS runs in the click. The presentation is a compositor and raster repaint, not main-thread work: the compositor thread runs two 45–48 ms tasks, and the raster workers run 102 small tasks (77–86 ms in total). The main thread does 1–2 ms. The modal is a full-screen overlay with `backdrop-filter: blur(6px) saturate(115%)`; the app behind it is rendered for the blur. Removing the modal repaints the app without the blur.

The journey clicks are real now. `tools/cwv_probe.mjs MODE=journey` clicks the filter, the search and the 10 cards with Playwright. `tools/perf_round.mjs` uses real clicks for the 10 cards; its filter and search timing steps are scripted measurements. Event Timing reports each real click. In the journey runs the card clicks are 64–96 ms; the Acknowledge click is still the slowest. Before this change the card clicks were scripted and Event Timing did not report them, so the journey INP was only the Acknowledge click.

The 0.408 app reveal is a different event. In the latest 3 runs:

| Event | Time |
|---|---|
| `#main-app-container` becomes flex | 256–292 ms |
| Modal shows | 420–470 ms |
| Loader hides | 726–774 ms |
| Acknowledge click | 1001–1066 ms |

The 0.408 shift appeared in 2 of the 3 runs, at 406 and 437 ms, about 600 ms before the click. In the third run it did not appear. In no run did it fall inside the click. So the click does not trigger the 0.408 reveal: the app container was already flex about 600 ms before the click. The click is the first time the user sees the app, and it pays for the repaint that the modal's blur hid.

A fix would drop the `backdrop-filter` on the modal, or replace the blur with a plain translucent background, then re-measure with `tools/profile_ack.mjs`. Hiding the modal with `visibility` alone still removes the blur and forces the repaint. I did not make that change here.

## Results (latest run, fixed build)

| Measure | Budget | Shell | Fixture | Result |
|---|---|---|---|---|
| TTFB | — | 2.4 ms | — | pass |
| DOMContentLoaded | — | 285 ms | 312 ms | pass |
| Load | — | 359 ms | 353 ms | pass |
| First contentful paint | 2.5 s | 248 ms | 268 ms | pass |
| Largest contentful paint | 2.5 s | 248 ms | 268 ms | pass |
| DOM nodes | 3,000 | 1,382 | 1,986 | pass |
| Longest task | 50 ms | 0 ms | 96 ms | fail (P3) |
| Open one account (time to content) | 200 ms | — | 79 ms | pass |
| Open one account (Event Timing) | 200 ms | — | 56 ms | pass |
| Apply one filter | 200 ms | — | 2.9 ms | pass |
| One search | 200 ms | — | 0.7 ms | pass |
| JS heap after load | — | 4.4 MB | 9.5 MB | pass |
| Heap growth, 10 screen changes | 20 MB | — | 2.3 MB | pass |
| CLS | 0.1 | 0.441 | 0.849 | fail (P6, P7, P8) |
| INP (slowest interaction) | 200 ms | 0 | 208 ms | fail (P5) |

- `inpMs` is the slowest interaction, not the 98th percentile that INP uses. Treat it as a proxy.
- `openMs` is wall clock and includes the Playwright click. `openInp` is the click's Event Timing duration.
- The journey card clicks are real. The latest `perf_round.mjs` run (`test-results/perf-real2/`) reports INP 184 ms (runs 152, 184, 192), still the Acknowledge click; the card clicks are 64–96 ms. The filter and search timing steps in that tool are scripted measurements, not part of the INP journey.

## Findings

| ID | Type | Severity | Area | State | Evidence |
|---|---|---|---|---|---|
| P1 | Perf | High | First paint | Fixed in round 2: 8,644 ms → 324 ms on a cold cache | `test-results/perf-baseline/perf.json` |
| P2 | Perf | Medium | Page weight | Fixed: payload and diagnostics code is out of the HTML and deferred | `perf.json`, `perf-p2-baseline/perf.json` |
| P3 | Perf | Low | Main thread | Open: one 99–120 ms task, which is the first layout of the page CSS. No small code fix exists | `test-results/profile/trace.json` |
| P4 | Perf | Low | Page weight | Open: 1.15 MB of HTML still parses on every load, and 44 inline blocks remain | `perf.json` |
| P5 | Perf | Medium | INP | The Acknowledge click is 96–232 ms across 12 runs (median 152): input 2–3 ms, processing 1–2 ms, presentation 93–204 ms. The handler is 1–2 ms; the time is a compositor/raster repaint after the modal's backdrop-filter is removed (two 45–48 ms compositor tasks, 102 raster tasks). It is not the 0.408 app reveal: that shift was at 406–437 ms, about 600 ms before the click. The journey clicks are real now; the card clicks are 64–96 ms and the Acknowledge click is still the slowest | `test-results/profile-ack-1..3/profile.json`, `test-results/perf-real2/perf.json` |
| P6 | Perf | Medium | CLS | **Fixed for the grid and filter bar** in round 5. The header wrap and the legend row no longer move the page at 1500, 900 and 390 px. The 0.9 that remains is the page start: the loader resize 0.441 (also on the login screen) and the app container reveal 0.408. The scripted steps add about 0.05 | `perf.json`, `perf-cls-baseline2/perf.json`, `test-results/cls-*/cwv.json` |
| P7 | Perf | Medium | CLS | Open: the loading screen resizes from 1180x790 to 1390x936 at the end, shift 0.441. Fix: keep the overlay at one size and animate with `transform` | `perf.json` |
| P8 | Perf | Low | CLS | Open: the app container goes from `display:none` to `flex` under the full-screen loader, shift 0.408. The user does not see it. Fix: keep the container in the layout with `visibility:hidden` | `perf.json` |

## Changes tried and not kept

| Change | Effect | Kept |
|---|---|---|
| Remove the forced reflow `void feed.offsetWidth` in the loading screen | Long task unchanged (101–125 ms, inside the run-to-run spread) | No |
| `content-visibility:auto` on the gallery cards | Not a valid test: the style was inserted at the first `</head>`, which sits inside a JS template string, so it never applied. Not retried | No |

## What to do next

1. P7 and P8 are now the top CLS items: 0.441 and 0.408. Both need a visual decision, so they are not a code-only fix. The scripted steps in the harness are not a cause; do not change the harness for CLS.
2. P4 and P3 are the same job: cut the page CSS. Remove unused styles and minify the HTML. Measure the long task after that, not before.
3. P5: the Acknowledge click is 96–208 ms (median 144), a compositor/raster repaint after the modal's backdrop-filter is removed. The handler is 1–2 ms. Drop the blur (or use a plain translucent background) and re-measure with `tools/profile_ack.mjs`. The record click is fine.
4. Rebuild the test package before use. The zip in `release/` was built from sha256 `e2327fdb8207`; the build is now `1500b1e3`.
5. Deploy, then re-run `node tools/perf_round.mjs` against the live URL and replace the round 1 figure of 6.36 s.
