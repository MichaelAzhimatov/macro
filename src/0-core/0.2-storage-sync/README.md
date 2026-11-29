**0.2 storage-sync** — one `Store` interface for days, foods and targets; screens never know where data lives.
In: a key-value backend (default localStorage). Out: `Store` with `problems()` listing anything unreadable.
Versioned keys `macro.v1.*`; a corrupt blob is reported and copied aside, never silently overwritten.
Sync support: `saveDay`/`saveFoods`/`saveTargets` stamp a rev on what changed and merge with what is stored (nothing is dropped, deletes are tombstones: `deleteDay`, `deleteFood`); `absorb…` takes in a server copy without marking it dirty; the journal (`dirty`, `clean`, `seen`, `initSync`) orders local changes with a counter, not a clock.
Days are stored one key per date (`macro.v1.day.<date>`), so one damaged byte costs one day; the old single blob is migrated once and kept. Anything unreadable is copied to `<key>.corrupt.<n>`, flags its kind in `damaged()` and stays in `problems()` until `acknowledgeProblems()`. Foods and food tombstones match by `normKey` (trim, lower case, collapsed spaces).
`eraseAll(backend)` removes every `macro.` key (data, kept copies, journal, sync settings) and nothing else.
