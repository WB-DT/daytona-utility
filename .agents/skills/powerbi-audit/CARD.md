# CARD — powerbi-audit

- Job: audit a local PBIP or TMDL project and write an evidence-based AUDIT-REPORT.md with AUDIT-TODO.md progress.
- Use when: a Power BI model or report needs a structured quality, metadata or anti-pattern review.
- Inputs: local PBIP/TMDL project files and the audit rule catalog.
- Output: AUDIT-REPORT.md plus AUDIT-TODO.md with findings tied to files and lines.
- Proof: each finding names the file and rule, with severity and a concrete fix.
- Limits: local files only; no Fabric service checks and no edits during the audit pass.
- Result: installed locally on 2026-12-16; not yet evaluated on this project.
