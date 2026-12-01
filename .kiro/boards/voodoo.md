# Voodoo

**Purpose:** An ICU pain map for patients who cannot speak: select where it hurts, how much, and what kind of pain.

## Slots

| Candidate ID      | Label     | Kind    | Position (x, y) | Group |
| ----------------- | --------- | ------- | --------------- | ----- |
| body:head         | HEAD      | phrase  | 50, 10          | body  |
| body:throat       | THROAT    | phrase  | 50, 20          | body  |
| body:chest        | CHEST     | phrase  | 50, 32          | body  |
| body:left-arm     | LEFT ARM  | phrase  | 25, 35          | body  |
| body:right-arm    | RIGHT ARM | phrase  | 75, 35          | body  |
| body:stomach      | STOMACH   | phrase  | 50, 48          | body  |
| body:back         | BACK      | phrase  | 50, 56          | body  |
| body:left-leg     | LEFT LEG  | phrase  | 40, 75          | body  |
| body:right-leg    | RIGHT LEG | phrase  | 60, 75          | body  |
| level:0           | 0         | phrase  | 5, 88           | level |
| level:1           | 1         | phrase  | 10, 88          | level |
| level:2           | 2         | phrase  | 15, 88          | level |
| level:3           | 3         | phrase  | 20, 88          | level |
| level:4           | 4         | phrase  | 25, 88          | level |
| level:5           | 5         | phrase  | 30, 88          | level |
| level:6           | 6         | phrase  | 35, 88          | level |
| level:7           | 7         | phrase  | 40, 88          | level |
| level:8           | 8         | phrase  | 45, 88          | level |
| level:9           | 9         | phrase  | 50, 88          | level |
| level:10          | 10        | phrase  | 55, 88          | level |
| kind:sharp        | Sharp     | phrase  | 65, 88          | kind  |
| kind:dull         | Dull      | phrase  | 72, 88          | kind  |
| kind:burning      | Burning   | phrase  | 80, 88          | kind  |
| kind:throbbing    | Throbbing | phrase  | 90, 88          | kind  |
| control:BACKSPACE | BACK      | control | 10, 5           | -     |
| control:SPEAK     | GOODBYE   | control | 90, 5           | -     |

## Compose Rule

The user selects in this order: body region, pain level (0 to 10, the standard numeric rating scale), pain kind.

- If all three are selected: "My <region> hurts, <level> out of 10, <kind>."
- If only body region and level: "My <region> hurts, <level> out of 10."
- If only body region: "My <region> hurts."
- Replace underscores and hyphens in region labels with spaces, and lowercase except the first letter.
- Level is the numeric label.
- Kind is the label as-is, lowercased.

When BACKSPACE is pressed, remove the last selection.

Example sequences:

- `["body:chest", "level:7", "kind:sharp"]` -> "My chest hurts, 7 out of 10, sharp."
- `["body:left-arm", "level:3"]` -> "My left arm hurts, 3 out of 10."
- `["body:head"]` -> "My head hurts."

## Safety Notes

- [x] All text meets 4.5:1 contrast minimum (white on dark surface)
- [x] No flashing or rapid motion
- [x] Labels are literal body parts and plain English pain descriptors
- [x] Every slot is reachable by scanning
- [x] SPEAK control is included
- [x] BACKSPACE control is included
- [x] No medical diagnosis or treatment advice in copy
- [x] The board says "hurts", not "pain level" or medical terms that might confuse the user

---

## Notes for implementation

- Body region positions form a rough human outline (head at top, legs at bottom, arms to the sides)
- Pain level 1 to 10 is a horizontal row near the bottom
- Pain kind descriptors are to the right of the level row
- BACK and GOODBYE are in the top corners for quick access
- No ornament or decorative graphics that might distract in an ICU setting (calm mode recommended)
