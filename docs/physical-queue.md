# From the till to a table

A guest can order while other drinks are in progress. The cashier takes one payment at a time. The barista can collect a second order, work on several cups and call a name from the pass. A guest who pays stays for the order. If the call goes unheard, the barista can call again. The [service audit](service-audit.md) tracks the time these steps take on the shop clock.

A sale in the ledger still leaves an animation to finish. The queue can move while the customer crosses to the pickup point. A party has to collect the right tray and find its booked seats. After the last sale at closing, the report waits for the lift in a visible frame. Skip it with **Closing report** or **Esc**. With reduced motion the report can open straight away.

## How the checks work

[The shift replay](../tools/people/check-shifts.mts) starts the same seeded game as a new player, runs the real Three.js cast and replaces the expensive character meshes with empty joint roots. It samples a tenth of a real second at a time. At 4×, four tenths of a second of movement elapse per sample.

- **Reached the counter** means the lead guest came within 90 cm of the front of the register line before the sale. A low count can indicate traffic or a fast checkout. An order reaches the guest when the correct cup, carrier or bag is attached to that person's root. A companion can't collect it by mistake.
- **Late** means more than three seconds of movement between the sale and first seeing the item in hand. These are animation seconds. The customer already paid and the queue can continue moving. A longer delay can mean someone else needs to move aside.
- A shared table has separate bookings for the lead guest and every companion. The replay checks for double occupancy at every sample and compares each occupied chair to its reservation. A customer can still be on the way to a table when the one-hour break starts.
- At the door, the replay measures the distance from each visible person's center to both swinging leaves and the projecting pulls. A gap under 19 cm is flagged. This checks the walking path. Full limb and garment intersections need separate visual inspection.
- The replay checks for two people using the card reader at once. It also checks the identity of each visible guest against their ticket. The number of taps can differ from sales because preorders, payments and pickups cross the boundary at different times.

## Following the final cup

Previously a report could obscure a paid order mid-reach. In 70 full shifts, 4,358 of 4,367 handoffs appeared on the floor before settlement. The last nine reached the reporting boundary while still in transit. None remained missing from the cast after 12 seconds of movement. This exposed a timing problem even though the cash and stock balances were correct.

When pickup is visible, a short closing state now freezes the shop clock. A submitted pose alone can't dismiss it. The renderer checks for the right order in the guest's hand, waits for the GPU to complete the frame and then signals the report. A slow software renderer advances the first reach in small steps before drawing it. The handoff reuses the register camera's room lighting and depth. A missing rig or interrupted canvas has a fallback. Reloading the checkpoint books a single report with the same cash, wages, ingredients and closing time.

In the next run the report followed all nine pickups. The longest hold was 2.8 seconds on the replay clock. All 4,367 purchases reached the correct guest. Every one of the 2,166 diners and companions appeared in their booked chair. None of 219,954 doorway samples crossed the distance threshold. The replay still found 22 sales recorded before the guest had reached the counter and 79 pickups with a delay over three seconds, concentrated in promoted rushes.

| 14 full shifts per setup | Served | Reached the counter before sale | Item in hand | Late | Diners seated |
| --- | ---: | ---: | ---: | ---: | ---: |
| Jo and Mei | 818 | 818 | 818 | 0 | 391 |
| Promoted | 1,006 | 996 | 1,006 | 37 | 371 |
| Promoted at 4× | 1,006 | 999 | 1,006 | 36 | 371 |
| Owner alone | 986 | 984 | 986 | 4 | 355 |
| Dine-in only | 551 | 548 | 551 | 2 | 678 |

An additional 32 staffed hours and 32 owner-only hours had 737 pickups. All reached the counter before the sale and all got the right item within three seconds. Eleven of 191 diners were still on their way to a chair when the forecast interrupted service.

## Replay

Use the first command for the main entrances and the second for the one-hour boundary. The busy, fast, owner and here cases run all advertising campaigns. Jo and Mei cover the staffed cases.

```sh
LIVE=1 DETAIL=1 node --import tsx tools/people/check-shifts.mts 14 normal busy fast owner here
LIVE=1 DETAIL=1 node --import tsx tools/people/check-shifts.mts 32 hour solo
node --import tsx --test src/lastPickup.test.ts src/world/drawing/state.test.ts
npm run build
WEBGL=1 node --import tsx tools/last-cup.mjs
WEBGL=1 HERE=1 LOCAL=1 AUTO=1 node --import tsx tools/last-cup.mjs
```

The browser checks use the production build and a real customer. The first runs the worker and the second runs the inline canvas with an automatic pickup. Set `REDUCED=1`, `RELOAD=1` or `SKIP=1` separately to exercise the other routes. Omitting `WEBGL` checks the graphics fallback. These runs check local browser behavior. They don't establish performance on a particular phone or graphics card.
