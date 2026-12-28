# Performance pass — BevLytiq_Sales_Hub.html

Build: `1.0.0-dataverse-2026-12-18`, round-4 flag-fix build (2026-12-28): 196,824 bytes, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`. Round-4 build measured on 2026-12-27: 196,137 bytes, sha256 `d04a85d3f818f351c23a948f31e9824263eabf667b50975bf533e195e058f02d`. Round-3 build measured earlier: 195,018 bytes, sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`.
Origin: local static server (`127.0.0.1`, `tests/server.mjs`), headless Chromium, fresh browser context per run, 3 runs per mode, median reported (range in brackets). Dataverse, MSAL and fonts are stubbed (`tests/helpers/bevlytiq-session.js` or empty 200s). These numbers cover the app shell and local logic, not live network latency. Date: 2026-12-27 (round 4); earlier session 2026-12-18 (round 3).

Method note: round-4 interactions are timed inside the page: the click or input is dispatched, then two `requestAnimationFrame` callbacks are awaited; FCP/LCP and long tasks come from `PerformanceObserver` and `getEntriesByType`. Round-3 numbers came from Playwright action round trips and include more harness overhead. The two sets are therefore not directly comparable, and the differences (round-4 numbers are lower for load and interactions) come from the method and normal session noise, not from a code speedup. The round-4 changes are one small markup change (`syncPill`) and CSS rules, about 1.1 KB more text; the engine is unchanged. No speedup or slowdown is claimed. The timings below were measured on the round-4 build (196,137 bytes) before the review-pass and flag-fix CSS/markup edits; those edits add 687 bytes of CSS and markup, change no script logic, and leave the engine unchanged (54,358 bytes), so the timings were not re-measured.

## Weight
| Item | Bytes |
|---|---|
| `BevLytiq_Sales_Hub.html` (HTML + CSS + JS in one file) | 196,824 (197,124 with headers) |
| Engine part of the file (3 JS parts) | 54,358 |
| Other assets | 0 local; font CSS is external (empty in tests); MSAL 2.14.2 loads on demand only when sign-in is used |

Requests on load: demo mode 2 (HTML + fonts.googleapis.com CSS); live-stub mode 11 (HTML, font CSS, stubbed Dataverse calls). Largest asset fetched: the HTML file itself (196 KB); no request over 1 MB.
Budget: page JS 2 MB -> pass (0.19 MB including markup).

## Measures (median of 3 runs, range in brackets; round-4 build)

| Measure | Demo mode | Live mode (stubbed) | Budget | Result |
|---|---|---|---|---|
| TTFB | 6 ms (5-14) | 5 ms (4-6) | – | pass |
| DOMContentLoaded | 98 ms (46-104) | 108 ms (107-111) | – | pass |
| Load event | 104 ms (98-120) | 109 ms (107-112) | – | pass |
| First contentful paint | 116 ms (112-136) | 120 ms (116-132) | 2.5 s | pass |
| Largest contentful paint | 116 ms (112-136) | 120 ms (116-156) | 2.5 s | pass |
| Long tasks over 50 ms | 0 median (one of 3 runs had 1 task, 73 ms) | 1 per run, 90 ms (89-95) (stub data load + first render) | < 200 ms interaction | pass (longest 90 ms) |
| DOM nodes after load | 285 | 246 | 3,000 | pass |
| DOM nodes after list + dialog | 241 | 211 | 3,000 | pass |
| JS heap after load | 10 MB | 10 MB | – | pass |
| JS heap after 10 screen cycles (50 tab clicks) | 10 MB | 10 MB | – | pass |
| Open Data connection dialog | 11 ms (10-12) | not measured in round 4 (round 3: 2-6 ms) | 200 ms | pass |
| Open Pipeline list | 14 ms (10-16) | 11 ms (11-17) | 200 ms | pass |
| Run a search on Pipeline | 31 ms | 30 ms (29-31) | 200 ms | pass |
| Open one deal (Today -> deal) | 24 ms (21-32) | 25 ms (24-27) | 200 ms | pass |
| Live payload per deal | – | full deal JSON, ~1-3 KB | – | small; fixture rows load in one or two GETs |
| CLS | not measured | not measured | 0.1 | not measured |

Notes: round-3 numbers (earlier session, Playwright action timings): demo DCL 218-345 ms, load 395-596 ms, FCP/LCP 228-356 ms, DOM 286, Pipeline 2-7 ms, search 48-51 ms, deal 56-68 ms, dialog 2-6 ms; live-stub DCL/load 84-104 ms, long task 65-85 ms, DOM 247, Pipeline 45-72 ms, search 48-51 ms, deal 121-142 ms. Round-4 numbers use the in-page timing method described at the top and were taken in one session; do not compare across the two sets. The round-4 DOM count after load is 285 (round 3: 286). Long tasks and paint entries were read with PerformanceObserver/getEntriesByType in the probe; no trace file was kept. A full refresh in live mode is 3 parallel GETs (one per table, paged with `@odata.maxpagesize=5000`) plus attribute metadata per table; the app renders once after all three finish.

## Largest costs
1. Inline engine + app script parsed on load (54,358-byte engine inside the 196,824-byte file).
2. Full re-render of the desktop or mobile mount on every save (`render()` rebuilds HTML strings).
3. Live load waits for all three tables in parallel before the first live render (one ~90 ms long task with stub data; grows with row count).

## Fixes in order
1. If live tables grow past a few thousand rows, filter the beverage log server-side by rep for non-managers (`$filter` on the mapped rep column) instead of loading all rows.
2. Split the engine into a separate cached JS file to drop `'unsafe-inline'` and enable browser caching (also closes security finding S1).
3. Add `$select` with resolved writable columns + payload when metadata is available to shrink responses.
