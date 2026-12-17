# Brownfield Redesign — Entry Workflow

Read when user wants to redesign, restyle, theme-swap (light↔dark), modernize or critique existing Power BI report. Greenfield workflow in `SKILL.md` still applies: every Step (0 → 7) runs, but in **delta-against-current** mode, not blank canvas.

## When this file applies

Brownfield intents:

- "redesign this report" / "restyle the visuals" / "make it look professional"
- "switch to dark mode" / "convert this to light theme" / "theme swap"
- "make it consistent with brand X" / "apply our brand"
- "modernize this report" / "bring this up to date"
- "the visuals don't match the rest of the dashboard"
- "fix the design of [specific page]"

These → default brownfield. Unclear (e.g. screenshot shown, redesign vs build new not explicit) → **ask** before proceeding.

## Entry workflow (6 steps)

1. **Load report** — confirm existing PBIP path w/ user.
2. **Screenshot all pages** — open in Desktop w/ `powerbi-report-author preview <path> --host desktop` (only bare preview can launch Desktop; run `powerbi-report-author preview <path> --host desktop --status` first: bare preview re-reads PBIR into window already holding report → discards unsaved edits), then capture w/ `powerbi-report-author preview <path> --host desktop --screenshot <dir> --all-pages` → "before" evidence.
3. **Diagnose** against:
   - `references/design/anti-patterns.md`
   - authoring anti-patterns
   - Pre-Flight Checklist in `references/design/pre-flight-checklist.md`
   - new design identity (compute gap)
4. **Emit re-design brief** (`mode: brownfield`) — list pages, visuals, themes, chrome that change + rationale per delta. Bookmarks + `visualLink` refs preserved unless redesign explicitly retires them; flag any targeting ids that change.
5. **Hand off to `authoring` mode** for surgical edits. Authoring runs `powerbi-report-author validate` after each batch → catches theme mismatches (`PBIR_THEME_*`), formatting drift (`PBIR_FORMATTING_*`), layout regressions before reload (common brownfield defects).
6. **Final Audit** — screenshot AFTER. Verify target tone delivered w/o breaking what worked.

## How each Step changes in brownfield mode

| Step | Greenfield | Brownfield delta |
|---|---|---|
| 0 — Data | Inspect model from scratch | Usually unchanged (same model) |
| 1 — Identity | Commit `tone` + `signature` | Capture `current_tone` AND `target_tone`; delta drives plan |
| 2 — Archetype Router | Route per page | AUDIT existing pages vs archetype rules + new identity; misfit pages → re-route or accept + document |
| 3–4 — Chart / Visual | Select + configure visuals | Keep useful visuals; replace only if visual no longer serves target question or identity |
| 5 — Theme | Adapt existing/custom theme to identity | Compute theme **delta**: which palette entries change, which `textClasses` move, which `visualStyles` defaults tighten. Document swap; no rebuild from scratch |
| 6 — Brief | Emit greenfield brief | Emit **re-design brief**: same template + brownfield fields (`current_tone`, `current_signature`, `mode: brownfield`) |
| 7 — Review | Pre-Flight Checklist | Same + brownfield items: every removed/replaced visual reasoned; theme swap keeps CF logic; dark↔light re-validates contrast pairs; bookmarks + `visualLink` refs survive visual id changes |

## Brownfield-specific Pre-Flight items

Besides standard `references/design/pre-flight-checklist.md`, verify:

- [ ] **Removed/replaced visuals** — every visual removed or type-changed is reasoned in brief (never silently dropped).
- [ ] **Conditional-formatting logic preserved** — theme swap (palette change, dark↔light) doesn't invalidate CF rules referencing palette slots; thresholds + color expressions still resolve.
- [ ] **Contrast re-validated** — light↔dark swap: every text/background pair WCAG-compliant before still compliant. See `references/design/accessibility.md`.
- [ ] **Bookmarks survive id changes** — renamed/replaced visuals → every bookmark referencing old id updated or explicitly retired. `powerbi-report-author validate` catches schema-level structure; manually check bookmark `visualLink` targets vs new visual ids.
- [ ] **Page background re-checked** — dark themes need page background darker than default `#F3F2F1`; confirm contrast vs new visual containers.

## Theme-swap shortcut (light↔dark)

Pure theme swap, no other redesign:

1. Read current theme JSON.
2. Produce sibling theme: inverted neutrals (page background, card surfaces, text colors, gridlines) + adjusted palette (often same hues, saturation/lightness tuned for new background).
3. Find theme changes needing per-visual updates (e.g. gradient stops, card accent bars, state-aware buttons) → record in redesign brief; `authoring` mode handles PBIR mechanics.
4. Full mechanics → dark mode authoring checklist in `authoring` mode.
