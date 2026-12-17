---
name: powerbi-local-demo
description: "Use when a Power BI report needs a local test-data showcase on the Local App Shelf and a Playwright page tour. Covers synthetic data, a Power BI-style local page, page explanations and demo evidence. Triggers: local power bi demo, local shelf report, page tour, explain each report page"
---

# Power BI Local Demo

Make a local, presentable Power BI-style version of a report when no live Dataverse
session is available. The local page shows the same report pages, measures and page
explanations against clearly labelled synthetic test data.

## Steps

1. Generate synthetic data that matches the semantic model table and column shape.
   Label it as local test data in the page header and in the data folder README.
2. Build the local page under `release/<app-id>/` with the shelf naming rules:
   one HTML page, local assets only, no sign-in, no live service calls.
3. Register the app on the Local App Shelf (`local-apps.html`,
   `tools/local_apps_server.mjs` routes, `tools/check-local-apps.mjs` entry).
4. Keep each report page on its own tab or route with a short "What this page
   answers" panel. Use readable labels and keyboard-reachable controls.
5. Add a Playwright demo that opens each page, checks the visible metrics and
   explanation text, and saves one screenshot per page plus a demo summary.
6. Run the shelf check, the local app check and the Playwright demo. Record the
   page list, explanations and pass counts in the demo summary.

## Rules

- Never put real customer or employee data in a local demo.
- Do not call the local demo "live Power BI"; label it as a local test version.
- Use the `app-playwright-suite` conventions for repeatable browser checks.
- Point users to the packaged PBIP/PBIX for refresh against the real source.
