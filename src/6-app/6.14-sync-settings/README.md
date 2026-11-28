**6.14 sync-settings** — Settings card for sync: server URL, key, Sync now, a plain status line, and the review of damaged data; auto-sync (debounced 3 s) after changes, at start and when the app returns to the front.
In: a `SyncController` (wraps 0.5 through 6.5's `syncNow`), the store, localStorage. Out: the card, and a Home pill text only when sync needs the owner.
The URL and key live in this phone's localStorage (`macro.sync.*`, plain text like the log itself, never synced or exported); only the last 4 characters of the key are ever shown.
