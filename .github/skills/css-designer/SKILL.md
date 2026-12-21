---
name: css-designer
description: Create consistent CSS themes, design tokens, layouts, and motion. Use for visual styling and CSS changes.
---
# CSS Designer
1. Review existing styles and visual conventions.
2. Define or reuse color, spacing, typography, and component tokens.
3. Implement mobile-first styles with visible focus and sufficient contrast.
4. Check light/dark themes, reduced motion, and visual regressions.

## Daytona-specific guidance
- Inspect `performance-review-portal.v524.css` and assets referenced by `index.html` before modifying portal styles; versioned CSS and asset paths are deployment-sensitive.
- `Managers Console.html` is a separate static application with its own assets. Scope changes to the requested app rather than applying broad styles across unrelated HTML utilities.
- Verify manager notification toast and drawer states if changing console layout.

Guardrails: Avoid broad selector leakage and unnecessary !important declarations.
Deliverables: Updated styles, responsive states checked, and known visual gaps.
