# CARD — powerbi-local-demo

- Job: create a labelled local Power BI-style showcase with synthetic data and a Playwright page tour.
- Use when: live source refresh is unavailable but each report page and explanation must be shown locally.
- Inputs: report page list, measure definitions, synthetic test data and shelf registration files.
- Output: local page on the shelf, page explanations, Playwright demo spec and screenshots.
- Proof: local shelf check, local app check and Playwright demo pass with one screenshot per page.
- Limits: local test data only; not a live Power BI connection and no service writes.
- Case: Action Tracker local Power BI page with seven explained report pages.
- Pass rule: every page opens, key numbers render, explanation text is visible and shelf check passes.
- Result: installed on 2026-12-16; run with the Action Tracker demo.
