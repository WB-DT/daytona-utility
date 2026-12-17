# Re-theming & Dark Mode — Workflow Reference

> From SKILL.md + theming.md. Read when switching existing report to new theme or applying dark mode to report w/ existing visuals.
> Theme JSON structure/creation → read theming.md (see `theming.md`) first.

Per-visual overrides (shapes, buttons, page backgrounds, cards) sit above theme in cascade → theme JSON change alone doesn't reach them. Re-theming = update theme file AND sweep inline overrides, one atomic step.

> **When is the full workflow needed?** Sweep req if visuals have explicit `objects` / `visualContainerObjects` color props. Fresh report w/ no inline color overrides (all inherited) → edit theme file alone; cascade propagates.
> Unsure → grep `definition/` for old-theme hex values; any hit outside theme file → sweep needed.

## Table of Contents

- Re-theming an Existing Report (continued in `re-theming-part-02.md`)
  - Why Theme Changes Don't Fully Propagate (continued in `re-theming-part-02.md`)
  - Re-theming Workflow (continued in `re-theming-part-02.md`) — Steps 0–4
  - Preventive Authoring: Theme-Adaptive Visuals (continued in `re-theming-part-02.md`)
- Dark Mode Authoring Checklist (continued in `re-theming-part-03.md`)
