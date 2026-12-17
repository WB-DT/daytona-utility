# CARD — powerbi-factory-ops

- Job: verify the Power BI workstation toolchain and convert PBIX files to PBIP with local data.
- Use when: the environment is unverified, only a PBIX exists, or service operations sit outside report/model authoring.
- Inputs: Power BI Desktop, Bun, report-author CLI, Desktop Bridge, Modeling MCP, PBIX and output folder.
- Output: toolchain check results and a PBIP project folder with TMDL, report files and cache.abf.
- Proof: doctor output, conversion log, validation result and copied cache file.
- Limits: never overwrites the source PBIX; no service writes without permission.
- Result: installed locally on 2026-12-16; conversion verified in the project on 2026-12-16.
