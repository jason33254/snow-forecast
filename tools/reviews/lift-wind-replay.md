# Lift wind replay

Run manually from a full checkout. The existing lift-reports branch retains
operator snapshots independently of forecast updates. Refresh both branches
before replaying. Run from the main revision whose forecast history you want.

```sh
git fetch origin lift-reports:refs/remotes/origin/lift-reports
node tools/audit-lift-wind.cjs 14 > lift-wind-replay.json
```

The argument is the lookback in days (1–90). The output includes the raw
operator rows, fetch and update times, commit IDs, resort forecasts and scores.
Times without offsets are JST. The script does not change production thresholds.

Each comparison uses the most recent committed wind profile available by
06:00 JST and no older than 36 hours. It replays the dashboard's resort-wide
snapshot thresholds including the site wind override. It does not reconstruct
live browser queries, individual cable exposure or the actual publication time.
Watch and high are alerts. Each lift-day contributes at most once.
A shared resort forecast means lifts are not independent samples.

Only an explicit wind suspension after the cutoff qualifies as an event.
Other causes, unreported causes and stale reports are not wind evidence.
A comparison without a suspension requires consistent hours and running
samples within 45 minutes of each other and both shift boundaries. Short stops
between checks can still be missed. Lead time ends at first observed report,
not the actual time of shutdown. Ratios are null without a denominator.

- Miss rate = FN / (TP + FN)
- False positive rate = FP / (FP + TN)
- False alarm ratio = FP / (FP + TP)

## Initial review

Through lift-reports commit 231ec56 and dashboard 51ce236, December 24–27,
2026 JST. The first and last days are partial. There were 10,611 observations,
477 lift-days and 21 resorts. No lift-day met the strict scoring criteria.
No wind shutdown could be confirmed from the captured rows. This does not
establish that lifts ran normally. Keep the existing thresholds.
