# Releasing the Performance Review portal

The portal is a static site served by GitHub Pages from `main`. A push to `main` is live within a
minute or two — there is no staging environment, so validation happens before the merge.

## Before merging to main

1. **Bump the build label** (single command; it rewrites all three references in `index.html`):

   ```bash
   npm run bump -- v524.100-render-reconcile
   ```

   The label must start with the numeric asset version; the bundles are requested with
   `?v=<number>` and `data-build` carries the full label.
2. **Run the checks:**

   ```bash
   npm ci
   npx playwright install chromium   # first time only
   npm run check                     # node --check on every bundle + asset-version consistency
   npm run test:smoke                # staged Playwright suite
   ```
3. **Validate a branch without publishing** — run the *Candidate check* workflow
   (Actions → Candidate check → Run workflow) on the branch or commit. It runs the same checks and
   never deploys.
4. Merge and push to `main`. The shared check job (`checks.yml`) runs on the push, on pull requests
   and on manual candidate runs. `static.yml` calls the same job as the gate in front of its Pages
   deployment, which becomes effective once the Pages source is GitHub Actions.

> **Pages source:** the repository currently publishes from the `main` branch, and a branch-source
> Pages build deploys on every push without consulting workflows. Until Pages is switched to
> **Settings → Pages → Source: GitHub Actions**, the checks report on a push but cannot hold a
> deployment back. Switch the source and `static.yml` becomes the gate.

## After the push

Confirm the live build actually changed before telling anyone it is released:

```bash
curl -fsSL "https://wb-dt.github.io/daytona-utility/index.html?cb=$(date +%s)" \
  | grep -o 'data-build="[^"]*"'
```

Compare the served bundles with the committed ones when a release matters:

```bash
curl -fsSL https://wb-dt.github.io/daytona-utility/performance-review-core.v524.js -o /tmp/live-core.js
sha256sum /tmp/live-core.js performance-review-core.v524.js
```

Pages can serve the previous build for ~30 seconds after a push; a stale `data-build` right away is
not a failure. Browser caches are handled by the `?v=` query, so the version must change whenever a
bundle changes.

## Rollback

Revert the offending commit on `main` and push; Pages republishes the previous code. Data written to
Dataverse is not affected by a code revert.
