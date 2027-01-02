# Round-Table Reporting Ruleset

This ruleset governs how reporting data is collected, updated, and displayed.
The round-table app, the local server, and any assistant work must follow it.

## 1. Scope
- Every monitored project under `test-results/<app>/roundtable/` must have a
  `tracker.json` file with current data.
- A project is monitored when its folder exists under `test-results/`.

## 2. Data completeness
- Each working day that produces work must have an entry in `tracker.json`
  `days` with a valid `YYYY-MM-DD` key.
- Every entry must include: `work`, `bugFixes`, `aiIntegrations`, `checks`,
  `hoursSaved`, `costSavings`, and `notes`.
- `costSavings` must be greater than 0 whenever `work`, `bugFixes`, or
  `aiIntegrations` is greater than 0. A day with work but zero cost savings is
  incomplete and must be corrected.
- `notes` must describe what was done that day in plain language.

## 3. Update cadence
- Tracker data must be updated after every work block that changes a project,
  and at least once per working day.
- Every fix request starts the five-stage automated workflow. Use the automated
  workflow for every change, keep its stages and notes current, and report new
  project progress in the tracker as soon as the work lands.
- When a fix request is marked done, the Automated workflow must show a tracker
  update reminder until today's tracker entry for its project is saved after
  completion. Use "Log progress" on the reminder to open today's entry.
- "No cost savings since last week" is a failure: every project must show cost
  savings for the most recent working week.
- After any code or data change, re-run `node tools/check-roundtable.mjs` and
  confirm it passes.

## 4. Horizontal status bar (primary reporting surface)
- The `#tracker-status` element is the primary horizontal status bar. It must
  remain visible, full-width, and readable on mobile.
- It must show the result of the last save or error in plain language.
- Do not remove or hide this element.

## 5. Reporting rules
- Reporting bugs (wrong totals, missing days, zero savings) must be fixed
  before any new feature work.
- Duplicate sections in the page markup must be removed; each section id must
  be unique.
- Live logs and trackers stay local under `test-results/<app>/roundtable/`
  (`feed.json`, `live-log.jsonl`, `tracker.json`).
- Reviewer reports (`test-results/<app>/final-agents/*.md`) and tracker updates
  (`test-results/<app>/roundtable/tracker.json`) must stay backed up under the
  tracked `roundtable-backup/` folder with its `manifest.json`. Backup keeps an
  entry when the local source file is missing; never prune the backup on a
  cleanup. Run `node tools/roundtable-backup.mjs` after adding or changing a
  report or tracker, and `node tools/roundtable-backup.mjs --restore` (add
  `--from-branch` to pull from the `roundtable-updates` branch first) to bring
  missing local data back. Restore keeps existing local files unless `--force`
  is given.
- The snapshot publisher publishes snapshot commits (`roundtable-published/`
  state and media, plus the tracked `roundtable-backup/` copy) to the
  `roundtable-updates` branch, not `main`, so `main` stays free for developer
  commits and pushes. Each snapshot is one fresh commit on top of the current
  `origin/main` tip, with the `origin/main` tree plus the snapshot; the branch
  is replaced with a lease-protected force push so rules and app files stay
  current and branch history stays one commit deep. Before each publish the
  publisher refreshes the backup from local files and restores missing local
  reports and trackers, so a cleanup cannot empty the round table. Run the
  publisher after code changes and online data updates.
- The online app served from `main` (GitHub Pages) reads its snapshot details
  and media from the `roundtable-updates` branch tree. Do not point it back at
  `roundtable-published/` on `main`.

## 6. Verification
- Run `node tools/check-roundtable.mjs` (must pass).
- Run `node tools/check-roundtable-publish.mjs` (must pass).
- Run `node tools/check-roundtable-media-size.mjs` (must pass, under 20 MB).
