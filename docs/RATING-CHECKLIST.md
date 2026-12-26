# Signed-in checklist (KPI ratings and Dataverse flows)

The automated suite runs without a Microsoft session: it can prove the table renders, restore and
aggregation behave, and manual rows survive, but the rating dropdowns reject programmatic changes in
that state. Run this checklist in a real browser after a release that touches the KPI table, the
rating controller or the submission path.

## Setup

1. Sign in with the review account on the deployed site.
2. Pick an employee and review period with last month's review available.
3. Open panel 2 (the side-by-side KPI table).

## Checks

- [ ] **Previous rating** — choose EE / ME / BE in a row's Previous rating; the colour updates
      immediately and survives a page change (panel 2 → 3 → 2).
- [ ] **Current rating** — set a This Month rating; typing a value afterwards does not clobber an
      explicitly chosen rating (auto-rating only fills a blank one).
- [ ] **Manual row rating** — add a KPI manually, set both ratings, remove the row, press
      **Restore Rows**: the row returns with both ratings and their colours.
- [ ] **Second review** — Start Over (or Reset local data) and begin a new review: no ratings, no
      KPI values and no manual rows carried over from the previous review.
- [ ] **DOCX export** — Complete & Submit preview: ratings, values and manual KPI rows appear in the
      exported document and in the summary preview.
- [ ] **Dataverse write** — submit a review in the test environment and confirm the KPI values and
      ratings land on the record (not just in the document).

Record the build label (`data-build`) alongside the results so a failure can be tied to a release.
