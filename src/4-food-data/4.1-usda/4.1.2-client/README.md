**4.1.2 usda-client** — browser-safe typed client for the public `/api/usda/search` and `/barcode/:code` routes of the Worker.
In: `usdaClient({ baseUrl, fetch? })`. Out: `search(q, limit)` / `byBarcode(code)` giving `{ ok, value }` or `{ ok: false, status, message }` (offline, not-found, bad-input, rate-limited, server).
Rows are shape-checked and `toFood(row, key)` (from 4.1) turns one into a per-gram Food plus the nutrients USDA did not report.
