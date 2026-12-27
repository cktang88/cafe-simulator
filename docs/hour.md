# One hour behind the bar

**One hour** gives you a typical hour's traffic when you unlock the door. In the starting shop, 7 AM to 3 PM, plan on six to eight orders before the break. A family ordering three drinks counts as one order. At normal speed the live hour takes two minutes. Reading the book, talking to customers and taking a pause all stop the clock. **Skip** advances a quiet stretch until the next arrival, decision or break.

Some parties walk in together. **Start 2** or **Start 3** (**B**) takes their payments in turn, then starts the round. With free group heads, espresso shots for different customers can run at the same time. Use **A** to take the next orders while you work. The checks wait for space on the bar.

**Speed up quiet time** in Settings runs an empty counter at 4×. The last few seconds before a guest arrives, a decision or closing play at the speed you chose. Tap **Auto 4×** to turn it off. Half speed, walks around the shop and receipts take priority. This preference stays on the device. The normal **Skip** button is still available with automatic speedup off.

**Full day** follows the street's actual morning, lunch and afternoon peaks. At normal speed an eight-hour shift in this mode takes 5 minutes 20 seconds before pauses. For a shop that only opens for one hour, either choice plays that hour through to closing.

## What happens at 8 AM

If you opened at 7 AM, the game pauses at 8. The slip compares sales so far with the forecast through closing. It also shows projected trading profit and flags ingredients that may run out, visitors who may pass and gaps in staffing. An order being prepared at the break stays on the bar. An unpaid guest keeps their place. You can close the game and come back to this decision.

- **Review stock** appears if the forecast shows a shortage. Try a single item by truck or courier, or adjust several pack counts on the same regular truck. A zero skips that item. When two or more ingredients block sales, the list opens with suggested quantities based on missing orders and typical recipes. Check how many extra orders you could fill and compare profit and cash. Only **Order** spends money. The delivery can arrive too late for a rush. Incoming packs reserve shelf space and leave tomorrow’s par settings alone.
- **Keep playing** lets you take over for the remaining hours. The street gets busier and quieter throughout the day. You can stop early in **Office → Hours**.
- **Simulate to close** finishes the same shift at your observed pace. The receipt splits the live hour from the rest of the day. Tips and expenses are separate from sales.

Trading profit counts what you use or waste today, plus operating expenses such as payroll, rent and courier fees. Paying for a large pack reduces cash now. Anything that carries over stays in inventory. A delivery can cut closing cash and still increase profit if you sell enough extra drinks.

Suppose you serve six customers and a seventh is waiting on three teas. The six sales are final. The teas are already reserved or in prep. They bring in one sale at handoff. Later customers can still order something else when the tea runs out. If they came specifically for that tea they may leave. Ordering extra stock, booking another worker or changing the hours affects this result.

## Who takes over after the rush?

Suppose Jo and Mei work 7–9 AM and you stay open until 3 PM. If they handled the opening hour, check **I’ll cover the till · 9 am–3 pm** to take the line once they clock out. The forecast updates immediately. You still pay their scheduled wages. The owner works without a wage.

![The owner covering 9 AM to 3 PM after the team’s short shift](studies/handover.webp)

If you took no orders, the box starts unchecked. If you worked alongside the team, check which option is selected. Leave it unchecked and nobody takes new counter orders during the gap. Paid orders still go out. The choice survives deliveries and reloading the break. It applies to **Simulate to close** for today only. **Keep playing** returns control to you.

The box appears after a staffed hour with enough orders to judge the pace and a gap in the schedule. If visitors timed out or you turned someone away, choose **Keep playing** to take the remaining orders yourself.

With a teammate on duty, pick **Team → My role → Specials** or **Requests** for first choice of those tickets. After a busy enough hour without missed orders, the forecast follows which ones you took and how soon you used **Pass to team**. If you always let Jo handle the regulars, you can keep making the specials. Once Jo clocks out, covering the till includes every kind of order.

## How later service works

1. Estimate traffic for each open hour from day of week, street activity, reputation, weather, promotions and the board. Give the live hour the daily average. Adjust the remaining hours proportionally so a 5 AM opening does not add a second morning rush. A little jitter and some closely spaced pairs preserve lulls and simultaneous orders.
2. Observe how often and how quickly the owner takes orders, how long drinks wait on the pass, which paid checks you sent to the team, which cups were made by hand and with what accuracy. A shopper who passed on the menu has no bearing on how quickly you answered someone else. A customer in line at the break still has a chance to order. If the café is dine-in only and four people needed takeaway, serving the other three counts as covering the whole line. If you start offering takeaway just before the break, the forecast is more cautious about how much extra work you can handle.
3. If you took no orders and leave coverage off, only staff will take orders. If someone calls in sick, the forecast shows when you’ll need to cover for them. An hour with one accepted order and an empty board does not support a full day's output. A tiny sample limits how many later orders and hand-finished cups the owner can handle.
4. Run the same customers, equipment, employee schedules, pickup calls, tables, baking, deliveries, wages and restocking as live service. Decline optional paid interventions. Carry accepted phone orders through to collection. Book the sales, tips, wages, rent, utilities, waste and outstanding debts once.
5. Use the same underlying draws for each afternoon arrival, the guest’s initial choices and their service experience when comparing deliveries. A sold-out drink still changes what someone buys, how busy the queue gets, who is at the tables and the reputation that attracts more customers. A skipped sale alone cannot reroll the weather or the next gap between arrivals.
6. Keep the forecast separate from the live save. A change in the shop invalidates the estimate. Confirming an unchanged forecast uses the prepared result.

## Costs and limits

Time compressed for the player is still time worked by the staff. At the original lease, eight hours of utilities are included. Additional time with the doors open costs $2.75 per hour in quarter-hour increments. A closing backlog can lead to overtime. Owner labor is unpaid. A late shift can slow tomorrow's drink assembly. A teammate provides cover for rest, and two provide more. Espresso extraction and brewing keep their physical duration.

The traffic curve, two-minute round, pricing, shift thresholds and slowdown are design choices. They are not industry averages or a payroll model. Owner effort is estimated from time and overlap with the team. The game does not track individual meal and rest breaks. These sources informed the direction of the effects.

- [NIOSH on fatigue and work](https://www.cdc.gov/niosh/fatigue/about/index.html) covers attention, reaction time and work schedules.
- [OSHA on long hours](https://www.osha.gov/worker-fatigue) and [managing fatigue](https://www.osha.gov/worker-fatigue/prevention) discuss scheduling, rest and adequate staffing.
- [NIOSH training on recovery between shifts](https://www.cdc.gov/niosh/work-hour-training-for-nurses/longhours/mod5/08.html) provided a reference for a short turnaround after a long shift. The guidance was written for nursing.
- [ENERGY STAR for restaurants](https://www.energystar.gov/buildings/resources-audience/small-biz/restaurants) describes the energy used by cooking equipment, refrigeration, lighting and hot water.

## Replay the comparison

Run `node --import tsx tools/economy/hour.mts`. To save each observation, set `JSON=/tmp/cafe-hour.json`. Set `SEEDS=3 DAYS=2` for a shorter run or `ONLY=phone` for the phone-order path. No WebGL context is needed. The standard run checks 588 receipts. It compares the full saved state after accepting a preview to a separate settlement from a reload. It also tests a shop where the owner never takes a single order.

The following run used twelve starting seeds for four consecutive days per schedule. Each owner took the line after about 1½ simulated minutes and handed over each ready order. All other conditions, including inventory carryover, followed the game. Results show mean orders, with more than one cup possible per order.

| Opening hours | Owner took in the live hour | Served by simulated close | Served playing a full day |
| --- | ---: | ---: | ---: |
| 7 AM – 3 PM | 6.83 | 55.69 | 55.88 |
| 5 AM – 10 AM | 7.21 | 37.44 | 38.06 |
| 8 AM – noon | 7.42 | 29.81 | 30.73 |
| 8 AM – 10 AM | 10.88 | 21.48 | 22.06 |
| 7 AM – 3 PM with Jo | 6.79 | 55.77 | 57.23 |

These are seed-specific checks of the model. A changed menu, rush-hour campaign, staff sickness, ignored queue or different timing changes the receipt. The two modes preserve much of the same demand but produce different individual visits. For focused failure cases, run `node --import tsx --test src/sim/featured.test.ts`.
