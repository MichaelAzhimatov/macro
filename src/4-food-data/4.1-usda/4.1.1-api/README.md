# 4.1.1 usda-api — tiny read-only HTTP API over the USDA database (GET /search, /food/:id, /barcode/:code), for a Cloudflare Worker + D1.
In: `handle(request, db, { origin })` with a `Db` (`nodeDb` or `d1Db`). Out: JSON responses; `exportD1` writes SQL batches for `wrangler d1 execute --file`.
Export: `npx vite-node src/4-food-data/4.1-usda/4.1.1-api/export-cli.ts [usda.sqlite] [outDir]`
