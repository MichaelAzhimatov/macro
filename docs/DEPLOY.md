# Deploying the sync Worker (written, not yet run)

The owner runs these once, from the repo root, with their own Cloudflare account.
Nothing here is automated, and no real ids or tokens ever go into git.

1. **Log in:** `npx wrangler login`
2. **Create two D1 databases** and note each `database_id` printed:
   `npx wrangler d1 create macro-data` and `npx wrangler d1 create macro-usda`
3. **Create the OAuth store** (used by the Claude connector): `npx wrangler kv namespace create OAUTH_KV`, and note its `id`.
   Also decide `PUBLIC_URL` (the Worker's own https origin) and `APP_TZ` (your IANA time zone).
3. **Configure:** `cp wrangler.toml.template wrangler.toml`, then fill the `<PLACEHOLDERS>`
   (worker name, the two database names and ids, the KV id, `PUBLIC_URL`, `APP_TZ`, `APP_ORIGIN` = the app's exact origin, no trailing slash).
   `wrangler.toml` is git-ignored.
4. **Create the user-data tables** (the same file also creates the row tables and the change counter; it is safe to run again after an upgrade):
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
7. **Validate, then deploy:** `npx wrangler deploy --dry-run` first. It checks the config, including the rate limit bindings.
   If it rejects `[[unsafe.bindings]]`, switch those two blocks to the `[[ratelimits]]` form shown in the template's comments.
   Then `npx wrangler deploy`.
8. **Check:** `curl https://<worker>/api/usda/search?q=whole%20milk` returns rows;
   `curl -H "Authorization: Bearer <token>" https://<worker>/api/data/days` returns `{"updated_at":null,"value":[]}`;
   without the header it returns 401.

## Deploy order
Deploy the server first, then update every phone before relying on set types/RPE — an older app strips fields it doesn't know.

## How the data routes behave
- All of `/api/data/*` needs `Authorization: Bearer <OWNER_TOKEN>`; `/api/usda/*` is public reference data.
- The client sends the **whole** record (a full Day, the whole foods blob, a whole list). The server validates it with
  the same readers the app uses, stores it, and returns `updated_at`.
- The server decides conflicts: update with `If-Match: <updated_at you last read>`, create with `If-None-Match: *`,
  send neither and you get 428. A stale or already-existing row gives 412 with `{ error, current: { updated_at, value } | null }` (`current` is null when the row does not exist);
  merge and retry. There is no DELETE: a deletion is a tombstone inside the Day.
- `PUT` answers 422 with the reader's problems when nothing readable was sent; fixes the server had to make come back as `warnings`.

## Connecting Claude (block 5.1)
1. In claude.ai: Settings, Connectors, Add custom connector. Name it, and enter `https://<worker>/mcp` as the URL.
   Leave the OAuth client fields empty (Claude registers itself).
2. Click Connect. A page from your Worker asks for the owner token: paste the same `OWNER_TOKEN` and press Allow.
3. Try "what have I eaten today?". Write tools (log_meal, log_weight, add_food, save_item) ask for confirmation in Claude unless you allow them.
4. To revoke access: remove the connector in Claude, or delete the KV namespace entries (`OAUTH_KV`) and redeploy.
Notes: the connector is stateless and has no UI; a meal logged here appears on the phone after its next sync pull.
- Rate limits use Cloudflare's Workers Rate Limiting bindings (`RL_CONSENT`: 5 per minute per address on `/authorize`; `RL_AUTH`: 120 `/api/data` requests per minute per address, counted before the token is compared; 20 failed logins also lock an address for 15 minutes in `OAUTH_KV`),
  declared in `wrangler.toml.template`. If either is missing the Worker answers 500 "misconfigured" to everything except public USDA lookups. Requests without `CF-Connecting-IP` are refused.
- The consent page checks the one-time page handle and its browser cookie before it looks at the token, and every failure looks identical, so a token cannot be tested without a fresh page each time.
- On top of that the consent page locks an address (by `CF-Connecting-IP`) after 5 wrong tokens: further attempts get 429 for 15 minutes after the last miss, even with the right token. Counters live in `OAUTH_KV` with a TTL.
- The phone sync client (lane C) is being rebuilt to send `If-Match` / `If-None-Match`. Until it ships, the old blind PUT gets 428, which is expected.

## Moving an existing log to row tables (storage v2)
After deploying the new Worker, run the one-off move once per database, repeating until `remaining` is 0:
`curl -X POST -H "Authorization: Bearer <token>" https://<worker>/api/data/migrate` returns `{"migrated":N,"remaining":M}`. It is safe to repeat; the old day records are kept. When it reports 0 remaining, old apps that still PUT whole days get `410 moved to rows — update the app`.

## Verify on real D1 once, before trusting the row tables
The row merge relies on four D1 behaviours. They hold on node:sqlite (the tests), but check them on the real database with throw-away `probe_*` tables.
Run each from the repo root; `DB` is your user-data database name. Clean up at the end.

1. **A batch is one transaction and rolls back as a whole.**
   `npx wrangler d1 execute DB --remote --command "create table probe_a (id text primary key)"`, then
   `npx wrangler d1 execute DB --remote --command "insert into probe_a values ('x'); insert into probe_a values ('x');"` (the second must fail), then
   `npx wrangler d1 execute DB --remote --command "select count(*) c from probe_a"`. Expect **0**. A 1 means statements commit one by one: do not deploy.
2. **RETURNING in a batch is empty on a conflict or when nothing matched** (the compare-and-swap relies on it).
   `npx wrangler d1 execute DB --remote --json --command "create table probe_b (id text primary key, v int); insert into probe_b values ('a', 1); insert into probe_b values ('a', 2) on conflict (id) do nothing returning id; update probe_b set v = 9 where id = 'zzz' returning id;"`
   Expect the last two statements' `results` to be `[]`.
3. **The scalar subquery sees the counter bump made earlier in the same batch.**
   `npx wrangler d1 execute DB --remote --command "create table probe_c (user text primary key, seq int); create table probe_w (id text primary key, seq int)"`, then run twice, changing `'a'` to `'b'` the second time:
   `npx wrangler d1 execute DB --remote --command "insert into probe_c (user, seq) values ('u', 1) on conflict (user) do update set seq = seq + 1; insert into probe_w values ('a', (select seq from probe_c where user = 'u'));"`
   then `select * from probe_w`. Expect seq **1** for `a` and **2** for `b`.
4. **No read replicas for this database** (a replica could serve an older counter than the rows). `npx wrangler d1 info DB --json`: read replication must be off or absent (also check the dashboard setting).

**Easier, and closer to the real thing: the probe.** Checks 1 to 3 above use `wrangler d1 execute`, which is not the Worker's `env.DB.batch()`. After deploying, run the throw-away probe once (it uses random `probe_*` tables and drops them itself):
1. `npx wrangler secret put PROBE` and enter `1` (the route is off unless it is exactly `1`), then `npx wrangler deploy` if wrangler asks.
2. `curl -X POST -H "Authorization: Bearer <token>" https://<worker>/api/data/_probe` returns `{"pass":true,"rollback":{...},"returning":{...},"counter":{...}}`. Any `"pass":false` names what went wrong: do not rely on the row tables.
3. **Then switch it off:** `npx wrangler secret delete PROBE`. Check 4 (read replicas) is still manual. Keep checks 1 to 3 as the fallback if the probe cannot run.

Clean up (only if you ran checks 1 to 3 by hand): `npx wrangler d1 execute DB --remote --command "drop table probe_a; drop table probe_b; drop table probe_c; drop table probe_w"`.

