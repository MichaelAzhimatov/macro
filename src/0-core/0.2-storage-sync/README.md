**0.2 storage-sync** — one `Store` interface for days, foods and targets; screens never know where data lives.
In: a key-value backend (default localStorage). Out: `Store` with `problems()` listing anything unreadable.
Versioned keys `macro.v1.*`; a corrupt blob is reported and copied aside, never silently overwritten.
Sync support: `saveDay`/`saveFoods`/`saveTargets` stamp a rev on what changed and merge with what is stored (nothing is dropped, deletes are tombstones: `deleteDay`, `deleteFood`); `absorb…` takes in a server copy without marking it dirty; the journal (`dirty`, `clean`, `seen`, `initSync`) orders local changes with a counter, not a clock.
