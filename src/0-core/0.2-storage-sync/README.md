**0.2 storage-sync** — one `Store` interface for days, foods and targets; screens never know where data lives.
In: a key-value backend (default localStorage). Out: `Store` with `problems()` listing anything unreadable.
Versioned keys `macro.v1.*`; a corrupt blob is reported and copied aside, never silently overwritten.
