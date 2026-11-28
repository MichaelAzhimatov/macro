**0.4 sync-server** — Worker routes `/api/data/*`: days, foods, targets and lists in one D1 table `user_data` (owner_id on every row).
In: `handle(request, db, { OWNER_TOKEN, APP_ORIGIN }, listValidators)`. Out: JSON; bodies are checked with the 0.2 readers, nothing unreadable is stored.
Client sends the whole record; last write wins; `updated_at` lets the client spot stale writes. Entry file: `src/worker.ts`. Deploy: `docs/DEPLOY.md`.
