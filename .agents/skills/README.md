# Local app skills

Local working copy of the app workflow skills for this project.
Imported from the Freebuff account on 2026-12-15. There are 21 skills.

## Workflow order

1. `html-app-team` — main workflow for build, change, test or review of an HTML app (Stages 0–10).
2. Release loop: `app-release-director` calls `app-security-pass`, `app-perf-pass`, `app-horde-lead`, `app-fix-order`, `app-regression-pass` and `app-release-packager`.
3. Persona passes called by `app-horde-lead`: `app-horde-newbie`, `app-horde-power`, `app-horde-chaos`, `app-horde-a11y`, `app-horde-mobile`.
4. Extra checks: `app-horde-fixtures`, `app-horde-signin`, `app-a11y-audit`, `app-static-analysis`, `app-threat-model`, `app-playwright-suite`, `core-web-vitals`.
5. Email alerts: `outlook-alerts`.
6. Every skill carries a `CARD.md` with its eval case and dated result.

## Source and local differences

The Freebuff account skills are the source for names, descriptions and instructions.
The local copies have these deliberate differences:

- `html-app-team/guide_deck.mjs` and `html-app-team/build_guide_pptx.py` match the current files in `tools/`. Do not replace a newer `tools/` file with an older skill copy. The account copy of `html-app-team` was updated on 2026-12-15 to hold the same resources.
- `core-web-vitals`, `app-horde-lead`, `app-horde-power` and `app-regression-pass` mark ACT paths and examples as examples, or take the page URL as a setting. The account copies were updated on 2026-12-15 to match the local wording and cards, so a re-import keeps the cleanup.
- Every local `CARD.md` marks its dated eval results as historical. They were not re-run on the current build. All 21 account cards have the same note.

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

- `html-app-team/`: `SKILL.md`, `CARD.md`, `guide_deck.mjs`, `build_guide_pptx.py`.
- All other skills: `SKILL.md` and `CARD.md`.
