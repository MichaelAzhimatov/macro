# 4.2 open-food-facts
What: one product by barcode from the public Open Food Facts API, as a draft food per 100 g (read-only, no key, generic User-Agent; fetch is injected).
In: a barcode and an optional `fetch`. Out: `lookupOff` -> `{ ok, draft }` or a friendly status; `draft.per100` has `null` where OFF has no number (never 0) and `micros` only what it reported.
A draft is never saved by itself: the user checks it in My foods (note: "from Open Food Facts — check against the label").
