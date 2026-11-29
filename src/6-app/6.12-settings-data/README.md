# 6.12 settings-data
What: the Settings screen: import an old log or food table (with a preview first), settle exercise names, export everything, erase everything on this phone (backup offered first, then a button and typing ERASE).
In: a 6.5 `Snapshot` and `App`, `onChange`, `onTargets`, `onBack`. Out: `SettingsScreen`; pure `previewLog`, `previewFoods`, `nameRows`.
Files are read in the browser only; nothing is uploaded. Merging is by date and never overwrites what is stored.
