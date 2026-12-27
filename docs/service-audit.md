# What actually happens during a rush?

A single tap should keep the line moving. It should still take a barista time to rinse a basket, steam milk or take a payment. Someone who has paid stays to collect their order. Customers can decide against entering a crowded shop. An unacknowledged guest can eventually leave.

## Try the difficult cases

- Select **One hour**. Open the door and use **A** on a line of guests. Watch the register take one payment at a time. Keep accepting orders while a shot runs. A second worker can take paid work without another click.
- Fit the third espresso machine, offer espresso and leave a few people at the counter. Press **B** and then **V**. A single grinder feeds three groups. With three simple espressos, look for simultaneous streams. The grinder gets faster with each upgrade. Each shot still takes 28 simulated seconds.
- Call a ready order, then start another one before the first customer collects. A missed name can need a second call. A long wait affects the guest's reaction and a cup can go cold. The cooling clock on the lead drink starts when that cup is finished, even if the rest of the tray takes longer.
- At the hour break compare **Review stock** with the cost of doing nothing. If a shift ends early, check who will cover the till. Then close the day and compare the forecast with actual cash flow, trading profit and cups used.

## Where time went

The first implementation often made the first drink before laying out the other cups. A group could receive a five-minute-old americano alongside a fresh cappuccino. The bar now sets out the round together, starts long infusions early and fits remaining work around booked tools and hands. Cup numbers stay in receipt order so the oat, decaf and extra-shot requests stay with their guests.

We compared [the prior build](https://github.com/cktang88/cafe-simulator/commit/b37d7cb) with [the change to the bar](https://github.com/cktang88/cafe-simulator/commit/991925a). Each played 96 seeds in five configurations. These were a solo opening, the same owner with all campaigns, and the promoted shop with Jo, Jo and Ria, or Jo and Mei on duty. The owner actively accepted work in the first two configurations. Employees handled the other three. The replay sampled every 15 simulated seconds and followed recorded bookings to their scheduled ends.

| Measure across 480 openings per version | Before | After |
|---|---:|---:|
| Drink tickets observed in prep | 4,788 | 4,796 |
| First listed cup held over two minutes | 867 | 114 |
| Any drink held over two minutes | 867 | 121 |
| Any drink held over four minutes | 135 | 0 |
| 95th percentile of longest cup wait per ticket | 3.21 min | 1.69 min |
| Maximum wait from finished cup to call | 5.60 min | 3.24 min |
| All orders collected within the live sample | 4,958 | 4,963 |

A ticket can contain several drinks. A wait here ends at the scheduled call, before the guest responds. Total tickets vary slightly because the service sequence changes availability and congestion. These are observations of the game. They do not establish café industry averages.

The same opening study observed 5,211 payments and 4,245 shots in the revised shop. No two observed transactions occupied the terminal at once. No observed owner readback conflicted with hands-on work on another order. The longest gap between an espresso dose and its extraction was 8.4 seconds. Once the final task ended, at most another 13.2 seconds remained to call the order.

## What happened after the hour

A separate stress run on [de9d654](https://github.com/cktang88/cafe-simulator/commit/de9d654) finished 1,680 shifts. It included 360 first days and 132 ten-day runs, with promotions renewed when affordable. It compared active work, by-hand preparation, letting staff run the shop and continuing live. It recorded 114,626 completed orders and 48,469 missed opportunities. The high demand deliberately tests reserves and staffing.

Across 120 promoted solo shifts with an active owner, 3,130 of 3,558 missed opportunities came from sellouts. Another 184 people declined to join a long line, 96 lacked seats, 90 wanted an unavailable type of drink and 58 objected to the price. Zero timed out. In runs with the owner inactive, 29 guests timed out with Jo alone and three with Jo and Mei. These counts include unacknowledged walk-ins. A subsequent [closing-time change](https://github.com/cktang88/cafe-simulator/commit/871251a) lets free workers greet someone before clocking out if the ordinary reservation for the owner would run past closing.

## Opening-hour checks after the arrival and forecast changes

In a second replay at [3d1fe85](https://github.com/cktang88/cafe-simulator/commit/3d1fe85), the owner accepted each line one second after the first customer reached the till. With the same number of customers spread unevenly over the hour, 62 of 64 starter shops offered two tickets together. Previously none did. On a promoted three-group machine, 22 of 64 shops offered three tickets and 20 pulled simultaneous shots for different parties. Milk, tea, the menu mix and the shared grinder all affect overlap. The starter machine has one group.

Setting a policy changes the number of people willing to order. It used to look like the owner had ignored part of the line. We replayed 40 mornings under each policy and compared two ways of finishing the day. Neither method recorded a single abandoned order in these 160 pairs. Here are the daily means. A quiet room had no calls, music or laptops.

| House rules | Orders with forecast | Orders played through | Profit with forecast | Profit played through |
| --- | ---: | ---: | ---: | ---: |
| Dine-in only | 26.98 | 26.95 | $142.42 | $142.58 |
| Takeaway only | 41.33 | 41.28 | $231.75 | $231.22 |
| Quiet room | 50.38 | 50.28 | $288.24 | $287.45 |
| Both service types | 53.53 | 53.63 | $303.35 | $304.30 |

Across 1,056 other opening hours, **Speed up quiet time** shortened the mean 1× session from two minutes to 82–93 seconds, depending on the owner’s reaction time. The check included 3.5 seconds to read the receipt. It covered browser ticks up to half a second and observed no accelerated tick crossing an arrival, a decision or a break.

## Repeat the checks

From the project root after installing the dependencies, run

```sh
node --import tsx --test src/sim/{barFlow,checkout,round,closingTill,forecastRole,featured}.test.ts
JSON=bar-observations.json node --import tsx tools/economy/bar.mts
SEEDS=12 DAYS=4 JSON=hour-observations.json node --import tsx tools/economy/hour.mts
```

For a historical comparison, use the same copy of [bar.mts](../tools/economy/bar.mts) under `tools/economy` in each checkout. The script checks all observed transaction intervals. Cashier readbacks run up to payment. Instant owner actions reserve the terminal from payment until it is free for the next guest. The [register](register.md), [equipment](bar.md) and [hour](hour.md) guides explain those controls and tradeoffs.
