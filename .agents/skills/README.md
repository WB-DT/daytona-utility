# Local app skills

Local working copy of the app workflow skills for this project.
Imported from the Freebuff account on 2026-12-15. Power BI skills were added on 2026-12-16 from the sibling `pbi-agent-skills` catalog. The `agent-command` entry point was added on 2026-12-31. There are 27 committed skill folders (36 in the full local working copy).

## Workflow order

0. `agent-command` — single entry point for a start-to-finish run: routes roles and skills, looks up missing agents, saves state for chats/models/branches, and exports the separate Copilot pack under `agent-packs/copilot/`.
1. `html-app-team` — main workflow for build, change, test or review of an HTML app (Stages 0–10).
2. Release loop: `app-release-director` calls `app-security-pass`, `app-perf-pass`, `app-horde-lead`, `app-fix-order`, `app-regression-pass` and `app-release-packager`.
3. Persona passes called by `app-horde-lead`: `app-horde-newbie`, `app-horde-power`, `app-horde-chaos`, `app-horde-a11y`, `app-horde-mobile`.
4. Extra checks: `app-horde-fixtures`, `app-horde-signin`, `app-a11y-audit`, `app-static-analysis`, `app-threat-model`, `app-playwright-suite`, `core-web-vitals`.
5. Email alerts: `outlook-alerts`.
6. Power BI workflow: `powerbi-factory-ops` for toolchain and PBIX to PBIP, `powerbi-semantic-model` for tables, measures and TMDL, `powerbi-report-cli` for PBIR pages and screenshots, `powerbi-audit` for local model and report audits, and `powerbi-local-demo` for the local test-data showcase and page tour.
7. Every skill carries a `CARD.md` with a dated result. The 21 account cards add an eval case and pass rule.

## Source and local differences

The Freebuff account skills are the source for names, descriptions and instructions.
The local copies have these deliberate differences:

- `html-app-team/guide_deck.mjs`, `html-app-team/finish_guide.py`, and `html-app-team/build_guide_pptx.py` match the current files in `tools/`. Do not replace a newer `tools/` file with an older skill copy. The account copy of `html-app-team` was last updated on 2026-12-15; `finish_guide.py` was added on 2026-12-17 and must be synced to the account copy before a re-import.
- `core-web-vitals`, `app-horde-lead`, `app-horde-power` and `app-regression-pass` mark ACT paths and examples as examples, or take the page URL as a setting. The account copies were updated on 2026-12-15 to match the local wording and cards, so a re-import keeps the cleanup.
- The 21 account `CARD.md` files mark their dated eval results as historical. They were not re-run on the current build. The five Power BI cards state their local install and verification status with dates.

## Update rule

1. Edit the local copy first.
2. If the skill is shared with the account, make the same change there.
3. Run the check from the project root:

   ```text
   python tools/check_app_skills.py
   ```

   It checks the skill list, header fields, `CARD.md`, tool and skill names in the text, bundled resources and the `tools/` copies.
4. To confirm that a real loader sees the skills, run from the project root:

   ```text
   uvx pbi-agent@0.70.0 skills list
   ```

5. Before a re-import from the account, keep the local differences above. Copy only files that changed in the account and are not newer in `tools/`.

## Bundled files

- `html-app-team/`: `SKILL.md`, `CARD.md`, `guide_deck.mjs`, `finish_guide.py`, `build_guide_pptx.py`.
- `powerbi-report-cli/`, `powerbi-semantic-model/`, `powerbi-factory-ops/` and `powerbi-audit/`: `SKILL.md`, `CARD.md` plus their original `references/`, `scripts/` and `assets/` from `pbi-agent-skills`.
- All other skills: `SKILL.md` and `CARD.md`.
