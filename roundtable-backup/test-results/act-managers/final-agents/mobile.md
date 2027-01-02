# Phone layout pass — ACT + Manager Console

## Result

Phone layout is clear: both apps fit 390 px with no horizontal overflow, and all 8 checks pass after 2 findings were fixed.

## Checks

8 of 8 checks passed.

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| M-01 | High | fixed | ACT account cards were missing at 390 px because a max-width: 1150px rule set .col-left .gallery-item { display: none !important; } and the… |
| M-02 | Low | fixed | Manager queue activity badge stretched to a full-width 285 x 18 px bar, and the filter selects clipped their labels to "All activi" and "Al… |
