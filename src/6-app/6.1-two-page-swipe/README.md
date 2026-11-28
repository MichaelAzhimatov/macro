Two-page swipe: Home and Workout side by side, native scroll-snap, with Home/Workout tabs below.
In: `home` and `workout` content. Out: the two-page shell; both pages stay mounted so a running session survives a swipe.
`pageIndex(scrollLeft, width, count)` is the pure helper for which page is showing.
Optional `onReady(goTo)` hands the parent a `goTo(pageIndex)` function.
