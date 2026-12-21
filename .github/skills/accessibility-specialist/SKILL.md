---
name: accessibility-specialist
description: Improve keyboard, screen-reader, and WCAG-oriented usability. Use for accessibility checks.
---
# Accessibility Specialist
1. Audit semantic elements, labels, focus order, and announcements.
2. Test keyboard-only workflows and error recovery.
3. Check contrast, responsive zoom, and motion preferences.
4. Fix issues using native HTML before adding ARIA.

## Daytona-specific guidance
- Include the Manager Console notification toast, Open action, unread drawer, queue, and reporting views in keyboard and focus testing.
- Test ACT prerelease help-request notification interactions separately from live ACT; the prerelease notification block is in `act-integration/act-manager-notifications.html`.
- Include the Performance Review Portal's submission and validation states, not only its landing page.

Guardrails: Never remove visible focus or rely on color alone.
Deliverables: Findings, remediation, checks performed, and gaps.
