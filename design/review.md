Review of version 1, December 23, 2026. Version 2 replaced this design; see `brand-sheet.md`.

# Design review

## Two directions

- **A, light plan** (`a.html`): panel beside a pale map, Archivo, square controls.
- **B, dark métro** (`b.html`): dark map, Barlow Condensed, a line diagram as the legend.

**Pick: A.** People come to read and compare names. A keeps the list, filters and map in view together, and all six colours stay readable on pale land. B had more character but its legend took the space the list needs. Its métro line became the mix bar in A.

## Loops

Screenshots at 1440 x 900, 820 x 1180, 844 x 390, 390 x 844, next to the references.

| Found | Fixed |
|---|---|
| Downtown was a pile of dots | Rings that count and show the mix; one mark per building |
| The open dot drifted off its ring and its name showed twice | The open organization draws its own mark and name |
| Labels ran under the larger rings | Label distance follows ring size |
| A phone swipe to the top fell back to half | The sheet goes on from where the finger left it |
| The first tap after a swipe did nothing in Chrome | Changed how the sheet blocks page scrolling |

## Scores

My own scores, not a user test.

| Part | Score | Reason |
|---|---|---|
| Layout | 9 | List, filters and map work together at all four sizes. On a phone the map keeps 62 to 71% of the screen. Loses a point: a landscape phone shows no list row until you scroll |
| Type | 9 | One family, clear order from title to name to sentence. Loses a point: street labels are small on dense blocks |
| Colour | 9 | Only organizations are saturated, so they stand out more than in the grey reference map. Loses a point: six types is the most a ring can show |
| Motion | 9 | Area change and phone card recorded frame by frame: 13 ms a frame, none dropped, clusters fade into each other. Loses a point: not tried on a real phone |
| Detail | 9 | Sources, shared buildings, empty results, keyboard, no-WebGL and city-only entries all have a designed state. Loses a point: no photos or logos, so cards are plain |

Average: 9.
