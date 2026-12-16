---
name: core-web-vitals
description: "Find and fix Core Web Vitals problems (LCP, INP, CLS) in an HTML app page with measured before and after values. Use when the user asks about load speed, slow clicks, layout jumps, or page experience."
---

# Core Web Vitals for an app page

Adapted from `addyosmani/web-quality-skills` — `skills/core-web-vitals`, MIT license.
Source: https://github.com/addyosmani/web-quality-skills
This version uses the tools in this project and simple English.

## Rule 0: measure first, then change one thing

Make no change before you have a number. Do not call a metric bad without runtime data.
This page is private. There is no CrUX or field data. Say that in the report. Use lab data only, and name the conditions: browser, viewport, stub or real network.

## The three metrics

| Metric | What it measures | Good | Needs work | Poor |
|---|---|---|---|---|
| LCP | When the big content shows | 2.5 s or less | 2.5 to 4 s | more than 4 s |
| INP | How fast a click or key press shows a result | 200 ms or less | 200 to 500 ms | more than 500 ms |
| CLS | How much the page jumps | 0.1 or less | 0.1 to 0.25 | more than 0.25 |

The budgets in `perf-report.md` are the same, plus a 50 ms limit on the longest task.

## Step 1: measure

Serve the page under test on 127.0.0.1 and set `TARGET` to its URL. Set `OUT` to the evidence folder. For the ACT page, serve `build/` on port 4411 and use `TARGET=http://127.0.0.1:4411/ACTPrerelease.html`.

```
TARGET=<served-page-url> OUT=test-results/perf node tools/perf_round.mjs
```

`tools/perf_round.mjs` does 3 cold runs and gives the median. It reports `fcp`, `lcp`, `cls`, `inpMs`, `longTaskMax`, `openMs`, `filterMs` and `searchMs`, for the shell (login) and for the fixture (signed in, data stubbed).
Read the single runs in `perf.json`, not only the median. A value that moves a lot between runs is noise; say so.

For the causes, use:

```
TARGET=<served-page-url> OUT=test-results/cwv node tools/cwv_probe.mjs
TARGET=<served-page-url> OUT=test-results/profile node tools/profile_longtask.mjs
```

- `tools/cwv_probe.mjs` names the elements that shift the layout and the slowest interaction.
- `tools/profile_longtask.mjs` writes a CPU profile and a trace, and lists what runs inside each task over 50 ms.

## Step 2: find the cause

- **LCP.** Look at the `largest-contentful-paint` entry first. The app is one HTML file with inline CSS, so the usual cause is a large first layout or a late font, not an image request. If the LCP element is text, check `fcp` too. If the two are close, the cost is layout and style, not download.
- **INP.** Read the `events` list from `cwv_probe`. The slowest click is the one to fix. In this app the usual cause is a full re-render with `innerHTML` after a click: the record list, the detail panel, or a filter. The task is slow because of layout and style work after the write.
- **CLS.** Read the `shifts` list from `cwv_probe`. Each entry names the nodes that moved. On the ACT page, for example, the largest shift comes from the app grid and the filter bar when the list grows or shrinks. That is a real shift, even when the user caused it.
- **Long tasks.** A task over 50 ms in `profile_longtask` with no JavaScript function above 1 ms is layout and style, not app code. Do not call it a record merge or a data problem without evidence.

## Step 3: fix, or write a finding

Make a change only when you can name the line. Keep the change small.
Then measure again with the same command, the same fixture and 3 runs. Put the before and the after in `perf-report.md`.
One changed number is not proof. If the two values are inside the run-to-run spread, report "no change" and keep the finding open.

If the cause needs a big change, such as cutting 1 MB of CSS, do not start it here. Write the finding in `perf-report.md` with the evidence path and stop.

## Rules

- Do not change the app to make a test pass.
- Do not claim a field improvement. Lab data cannot show it.
- Do not add a preload or a guess fix with no trace evidence.
- Keep the evidence files under `test-results/`. Never delete them.
- Write the report in simple English: short sentences, active voice.

## Output

1. A table: metric, budget, before, after, result.
2. The cause of each failing metric, with the tool and the file or line.
3. The state of each finding: Fixed, Open, or Not a problem, with accepted risk.
4. What you could not check.

## Card

Keep `CARD.md` in this skill. Update the dated result after each run. "Not run" is not a pass.
