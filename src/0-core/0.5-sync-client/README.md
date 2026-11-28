**0.5 sync-client** — keeps the phone (working copy) and the server (0.4) in step; offline-first.
In: `syncClient({ baseUrl, token, store, lists?, fetch?, now? })`. Out: `push()`, `pull()`, `sync()` (pull then push) returning `{ status, message, pushed, pulled }`.
Conflicts: meals of a day are unioned by (at, name), so neither side loses one; weight and other fields go to the newer change; foods, targets and lists go to the newer side.
