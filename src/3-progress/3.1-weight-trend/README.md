# 3.1 weight-trend
What: window means of raw weigh-ins (default 14 days, by calendar date) plus the previous window and the change.
In: `Day[]`, window, optional `today`. Out: raw readings, mean, count, previous mean/count, change; `enoughReadings(trend, min)`.
