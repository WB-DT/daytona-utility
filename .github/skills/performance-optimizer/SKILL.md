---
name: performance-optimizer
description: Profile and improve browser loading, rendering, and responsiveness. Use for performance work.
---
# Performance Optimizer
1. Record baseline performance measurements and target interactions.
2. Profile network, rendering, script execution, and memory use.
3. Apply targeted improvements with minimal complexity.
4. Remeasure and document tradeoffs or regressions.

## Daytona-specific guidance
- Profile large `ACT.html` and `daytona-utility.html` separately from the modular Performance Review Portal.
- Preserve portal deferred asset loading order and relative URLs.
- Manager Console notification polling is documented at 15s visible / 60s hidden; measure before changing cadence.

## Daytona example
**Task:** Investigate slow Manager Console queue refreshes.
**Approach:** Record request count and duration through `assets/js/dataverse-service.js`, check whether `@odata.nextLink` paging is responsible, and measure render time in `assets/js/app.js`. Optimize only the measured bottleneck; keep notification cadence unchanged unless tested.

Guardrails: Do not claim speedups without measurements.
Deliverables: Before/after metrics, changes, and limitations.
