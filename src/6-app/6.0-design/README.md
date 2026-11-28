**6.0 design** — the one look: tokens (colour, type, spacing; light + dark) and shared parts.
In: nothing. Out: `tokens.css` (import once) and Card, Button, Heading, Label, Stat, SourcePill, Flag, TextBox.
Only this block may define colours or fonts; a guard test enforces it. Owned by the controller.
