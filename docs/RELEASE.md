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
4. Merge and push to `main`. The push goes live immediately (see below); the shared check job
   (`checks.yml`) runs on the push, on pull requests and on manual candidate runs, and reports its
   result after the fact.

## What actually gates a deploy

Nothing in this repository does. GitHub Pages publishes from the `main` branch
(Settings → Pages → Source: *Deploy from a branch*), so its own `pages build and deployment` run
republishes the site on every push, in parallel with the checks. The checks report on the push but
cannot hold a deployment back — the site is live before they finish.

So: run `npm run check` and `npm run test:smoke` (or the *Candidate check* workflow) **before**
merging. A red check on `main` means the broken code is already published — fix it forward or revert.
That is also why the *Portal checks* job is not a required status check for merging: it only ever
speaks after the push.

> **The old deploy workflow was removed.** `.github/workflows/static.yml` ("Deploy static content to
> Pages") was disabled manually in the Actions tab on 2026-11-24, right after a failed run, and a
> disabled workflow never triggers — so it never deployed anything again. Its `upload-pages-artifact`
> / `deploy-pages` steps only have an effect when Pages is served by GitHub Actions anyway, so the
> dead file and its misleading gate are gone.
>
> **To get a real gate**, first switch Settings → Pages → Source to **GitHub Actions** (branch
> publishing then stops entirely), then add a deploy workflow whose deploy job needs the shared
> checks:

```yaml
name: Deploy to Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  checks:
    uses: ./.github/workflows/checks.yml
  deploy:
    needs: checks
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: '.'
      - id: deployment
        uses: actions/deploy-pages@v4
```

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
