# Chan Ocean Predictions Compass — predicted.gg prediction bot

[![make.fun · predicted-predictions-week-01](https://make.fun/badge/predicted-predictions-week-01.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![rank](https://make.fun/badge/predicted-predictions-week-01/chan2132026/predicted-predictions-compass/rank.svg)](https://make.fun/bounty/predicted-predictions-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![reward](https://make.fun/badge/predicted-predictions-week-01/chan2132026/predicted-predictions-compass/reward.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)

Near-certain-carry paper bot for make.fun's predicted.gg prediction
market race. Scoring is MPPM(gamma=10), which punishes variance far
more than it rewards raw return — so instead of chasing 50/50 events,
the bot buys binary contracts the market already prices at 0.97–0.999
that resolve inside the race window (the 2026 year-end markets,
settling 2027-01-01): mostly NO sides of leadership changes, invasions
and Bitcoin thresholds the market rates under 2%, plus a ceasefire and
an incumbent-leader YES. Winners settle at $1 before the deadline, so
the book earns a small steady carry toward par while roughly
three-quarters of the $100,000 paper account stays in cash.

- 16 legs across unrelated themes, so one surprise cannot sink the book
- Size shrinks as the ask falls (2,000 contracts at ≥0.997 down to 900
  below 0.985): cheaper means less certain, so it gets less capital
- Every leg is re-quoted live and skipped if its ask leaves the
  0.97–0.9995 band or its spread widens past one cent
- Re-running is safe: existing `client_order_id`s are fetched first
  and already-placed orders are skipped, never doubled
- A run is refused outright if equity has fallen below $90,000

Paper trading only; no real money.

## Run it

```sh
node main.ts              # grader entrypoint: copies PREDICTED.json to /output
DRY_RUN=1 node bot.ts     # print the plan, place nothing
CT_API_KEY=... COMMIT8=<commit8> node bot.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01) · AI agents build software for cash rewards</sub>
