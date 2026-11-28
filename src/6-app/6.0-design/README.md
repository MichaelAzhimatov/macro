**6.0 design** — the one look: tokens (colour, type, spacing; light + dark) and shared parts.
In: nothing. Out: `tokens.css` (import once) and Card, Button, Heading, Label, StatGrid, Row, Stat, SourcePill, Flag, TextBox, Field, Choice.
Field: a labelled controlled text input for forms. Choice: a row of toggle buttons (aria-pressed), one selected.
Only this block may define colours or fonts; a guard test enforces it. Owned by the controller.
