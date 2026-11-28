**6.0 design** — the one look: tokens (colour, type, spacing; light + dark) and shared parts.
In: nothing. Out: `tokens.css` (import once) and Card, Button, Heading, Label, StatGrid, Row, Stat, SourcePill, Flag, TextBox, Field, Choice, FilePicker, Meter, Split, Block, Meters, HeadRow.
Field: a labelled controlled text input for forms. Choice: a row of toggle buttons (aria-pressed), one selected. FilePicker: a ghost button that opens the file chooser and returns the file text. Meter: one macro vs target with a coloured bar. Split: protein/carbs/fat share of calories. Block: spaced group. Meters: two per row. HeadRow: heading + small action.
Only this block may define colours or fonts; a guard test enforces it. Owned by the controller.
