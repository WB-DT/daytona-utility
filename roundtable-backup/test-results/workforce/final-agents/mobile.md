# Mobile pass — round table project tracker

## Result

There is no page overflow at 390, 320 or 844×390 and the day dialog fits every viewport; the four issues found (day button size, hidden-note row height, sticky Date width, input text size) were fixed by Buffy and rechecked at 390 and 320 p…

## Findings

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| M-01 | Low | fixed | The 31 Log/Edit buttons are 40–42 × 22 px, below the 24 px minimum target height in WCAG 2.2 AA (2.5.8). Row spacing keeps the spacing exce… |
| M-02 | Low | fixed | A logged day with a long note makes its row 174 px tall while the Notes cell sits off-screen to the right (table 993 px wide), leaving a ta… |
| M-03 | Low | fixed | The sticky Date column is 139 px wide: 45% of the visible table at 390 px and 57% at 320 px (table window 312 / 242 px), so about one metri… |
| M-04 | Low | fixed | Day-dialog inputs use 13.44 px text (34 px tall). On iOS Safari, focusing an input below 16 px triggers page auto-zoom, which can push the… |
