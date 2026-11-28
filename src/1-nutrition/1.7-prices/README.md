**1.7 prices** — what food costs; its own table, never mixed with macros.
In: untrusted price rows, and meal parts `{key, amount, unit}`. Out: `{items, errors}`, `currentPrice`, `costOf`.
A food with no price, or in a different unit, is listed as unpriced, never guessed.
Callers must show "no price" when `unpriced` is non-empty, never 0.00 or a partial total as if complete.
