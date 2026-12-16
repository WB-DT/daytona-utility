---
name: app-perf-pass
description: "Measures load, long tasks, DOM size, interaction time, payload and memory for a large single-file app, with budgets. Use before a release or when the user asks about speed."
---

# Performance pass

Use when the user asks about speed, or before a release of a large single-file app.
Measure. Do not guess.

## Setup
1. Serve the app at 127.0.0.1 or its registered origin. Use the same build as the test pass.
2. Use Chromium with a cold cache. Run each measure 3 times and take the median.
3. Keep the fixture, the build hash and the origin in the report.

## Checks
1. Weight: bytes of the HTML, JS, CSS and payload assets. List the top 10 by size.
2. Load: TTFB, DOMContentLoaded, load, first contentful paint and largest contentful paint.
3. Long tasks: count tasks over 50 ms and name the longest one from the trace.
4. DOM: node count on load and after the main list renders.
5. Interaction: time to open one account, apply one filter, run one search and open one dialog.
6. Payload: size and time of the largest asset the page fetches.
7. Memory: JS heap after load and after 10 screen changes.
8. Network: request count on load, and each request over 1 MB.

## Budgets
- LCP 2.5 s.
- INP 200 ms.
- CLS 0.1.
- DOM 3,000 nodes.
- Page JS 2 MB.
- One interaction 200 ms.

## Rules
- Do not claim a speedup without a before and after number from the same machine.
- Do not change code in this pass.
- A budget miss is a finding, not a note.

## Report
Write `perf-report.md`: one row per measure with value, budget and pass or fail.
End with the three largest costs and the three fixes in order.
