# Running a shift away from the counter

For the game controls and the earlier bar tests, see [Service audit](service-audit.md).

The cashier can listen to the next request while the previous receipt clears. The next payment still needs a free reader. If nobody else is covering the bar, a worker can take a pair of drink orders when the second person risks walking out. A barista or all-rounder can also use this after a wait of 4½ game minutes. A waiting pickup, an agreed early departure or too little shift time for both drinks rules out a new pair.

The worker comes back to the bar after the pair. Paid tickets gain priority as they wait, including while a different party's order is in progress. A cashier can help with a paid drink after 90 game seconds if the barista is occupied. A call releases the worker for another ticket while the guest walks over. A paid guest can miss the first call and get another, or ask for a correction.

For a phone booking the time means **ready for pickup**. The crew leaves two minutes beyond the recipe for finishing and packing a drink round. When a worker chooses the next ticket, they also consider who would leave the line during that round. The guest pays on collection. A very busy bar can still miss the promise.

## Replays

We compared [e10494f](https://github.com/cktang88/cafe-simulator/commit/e10494f) with [ca263fe](https://github.com/cktang88/cafe-simulator/commit/ca263fe). Each build ran 480 promoted shifts from 7 am to 3 pm, using seeds 1 through 12 across ten consecutive days for each team. The owner did no manual service during the opening hour. We advanced by 15 game seconds at a time, chose the last free incident response and simulated the remaining hours. Sick leave can cause the forecast to cover a gap with the owner.

| Staff | Sales after changes | Mean arrival to payment | 95th percentile from payment to call | Unpaid timeouts before → after |
| --- | ---: | ---: | ---: | ---: |
| Jo | 8,034 | 4.81 min | 5.67 min | 25 → 14 |
| Mei | 8,017 | 6.28 min | 7.10 min | 93 → 91 |
| Jo and Mei | 8,315 | 1.53 min | 6.13 min | 2 → 0 |
| Jo and Ria | 8,152 | 2.88 min | 5.25 min | 0 → 0 |

- No paid guest timed out in either build. The earlier replay had 710 overlapping payments on one card reader. We found none in the 32,518 completed orders after the changes. Staff repeated all 1,256 missed staff calls.
- A cashier alone can still fall badly behind. Mei's average time to payment rose from 5.95 to 6.28 minutes. In the worst case one guest took 48 game minutes from walking in to pickup. Across all four teams there were 1,604 refusals to join long lines, up from 1,497. Competition for stock also mattered, with 11,564 missed opportunities due to sellouts.
- In a separate test, 976 staffed openings took a three-drink booking due at 7:15 am with up to six extra attempted arrivals. Late rounds fell from 517 to 341. The 95th percentile of delay fell from 5.98 to 4.49 minutes. Among 512 trials with at most two extra arrivals, late rounds fell from 167 to 77. These are stress tests with artificial opening clusters.
- In 144 paired promoted mornings with a full-day team, playing through after the first hour and taking the forecast produced the same sales counts, margin, staff handoffs and lost-customer counts by reason. In another 324 pairs across nine schedules, changing only the clock step from 0.19 to 1,400 game minutes preserved the tracked sales, margin, staff, tips, loss reasons and closing time. Neither comparison predicts how a human player will work.
- In the [staffing test](../src/sim/staffing.test.ts), adding Mei from 8 to 10 am averaged 8.17 extra orders and $24.71 more margin across 54 promoted, well-stocked days. Across 162 quiet days the extra coverage averaged 1.12 more orders and $20.98 less margin.

## Local checks

Run the focused tests from the repository root with dependencies installed.

```sh
node --import tsx --test --test-concurrency=1 src/sim/{cashierFlow,phoneRush,checkout,team,staffing,featured,forecastRole}.test.ts
```

The regression tests cover serial payments, simultaneous bar work, save and reload halfway through service, paid ticket priority, the quiet cashier, a busy pickup and clock-step consistency.
