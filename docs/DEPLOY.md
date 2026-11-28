# Deploying the sync Worker (written, not yet run)

The owner runs these once, from the repo root, with their own Cloudflare account.
Nothing here is automated, and no real ids or tokens ever go into git.

1. **Log in:** `npx wrangler login`
2. **Create two D1 databases** and note each `database_id` printed:
   `npx wrangler d1 create macro-data` and `npx wrangler d1 create macro-usda`
3. **Configure:** `cp wrangler.toml.template wrangler.toml`, then fill the `<PLACEHOLDERS>`
   (worker name, the two database names and ids, `APP_ORIGIN` = the app's exact origin, no trailing slash).
   `wrangler.toml` is git-ignored.
4. **Create the user-data table:**
   `npx wrangler d1 execute macro-data --remote --file src/0-core/0.4-sync-server/schema.sql`
5. **Build and load USDA** (the files are plain CREATE + INSERT, so load into a fresh database):
   ```
   npx vite-node src/4-food-data/4.1-usda/build-cli.ts          # data/usda.sqlite, ~2 min
   npx vite-node src/4-food-data/4.1-usda/4.1.1-api/export-cli.ts   # data/d1/001.sql … (each < 50 MB)
   for f in data/d1/*.sql; do npx wrangler d1 execute macro-usda --remote --file "$f"; done
   ```
   **Monthly refresh:** create a new D1 database (or drop `usda_foods_fts` and `usda_foods` first),
   load the new files, point `USDA` in `wrangler.toml` at it, redeploy. The loader never uses `IF NOT EXISTS`.
6. **Set the secret.** Generate it with `openssl rand -base64 32`, keep it in a password manager (the app needs it too), and paste it when wrangler asks:
   `npx wrangler secret put OWNER_TOKEN`
7. **Deploy:** `npx wrangler deploy`
8. **Check:** `curl https://<worker>/api/usda/search?q=whole%20milk` returns rows;
   `curl -H "Authorization: Bearer <token>" https://<worker>/api/data/days` returns `{"updated_at":null,"value":[]}`;
   without the header it returns 401.

## How the data routes behave
- All of `/api/data/*` needs `Authorization: Bearer <OWNER_TOKEN>`; `/api/usda/*` is public reference data.
- The client sends the **whole** record (a full Day, the whole foods blob, a whole list). The server validates it with
  the same readers the app uses, stores it, and returns `updated_at`. Last write wins; merging is the client's job.
  Compare `updated_at` to detect that another device wrote in between.
- `PUT` answers 422 with the reader's problems when nothing readable was sent; fixes the server had to make come back as `warnings`.
