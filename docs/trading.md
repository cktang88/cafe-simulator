# Running a shift

## Opening and prep

If the shop cannot open, choose the prompt beside **Open café**. The notebook goes to the relevant page with the item, sale price and required purchases. You can still pick a different item or make your own order.

- Available stock takes priority. A plain recipe may be added if the only option is a variation such as decaf. An occupied name gets a suffix.
- If purchases are needed and you can afford a morning of coffee, the slip quotes espresso beans and any necessary takeaway cups. Otherwise it quotes a lower-cost option such as lemonade. Check the number of servings before relying on a small order for the whole day.
- The book asks for a second action before a price correction or a bank draw. When the credit line and current cash cannot cover the next sale, the roaster can supply coffee on account. The terms show the fee, overdraft, bank balance and repayment schedule. Keep an eye on closing wages. **Team → Rush** limits an employee to the busiest three hours per working person.
- Once trading is possible, the opening prompt can point to overdue staffing decisions or an ingredient that expires at closing. Opening normally still works.

## Short dates and specials

Choose **Stock → Expiring** or inspect a shelf in the stockroom. For goods that need using today or tomorrow, the café can suggest a recipe, including one currently off the menu.

- **Feature today** lists the drink at its current price and uses a special slot until close. Stock is consumed during preparation. The count respects reserved ingredients and mandatory takeaway cups.
- **Bake 6 & feature today** makes one tray immediately before opening or starts it in the oven during service. There must be enough ingredients on hand, enough of the oldest lot and at least an hour left to sell the finished tray.
- **End special** restores the prior listing. The tray and its ingredient costs remain. Editing a price does not extend a feature. Removing a star or disabling a product manually takes precedence at close.
- The café leaves existing specials alone and never buys extra packs for this shortcut. It checks the sale price against ingredient costs, cup cost where applicable and the most flexible guest budget. For a more permanent change, use the star in **Menu**.

## Service and shift cover

While the café is open, **Office** shows the number of staff currently on duty and the remaining budget after scheduled bills. The cash balance includes money still owed for wages and rent.

- In **Team**, select a teammate’s ticket to see their customer at the counter. The top shortcut points to an order you can help with, taking ready drinks and work already in progress first. **My role → Requests** gives you first pick of orders such as oat or decaf. Use **Pass to team** if you want a free teammate to pick one up.
- Choose **Office → Hours** or **Team → Busy hours** to see the rest of the shift. The chart opens on the busiest remaining hour. Tap or drag across it, use the arrow buttons or press Home and End to check the first and last hours. The current hour includes only the parties still to come, accounting for commuter waves and the next guest already on their way.
- In the final hour of a shift, choose **Ask … to stay 1h** to see the cost and any shortfall. In **Hours**, check how many parties are expected during that extra hour and who else is scheduled. If several teammates can stay, choose **Compare extra hours**. Confirm to extend that shift once, up to ten hours total or the café’s closing time. Payroll is due at close. Overtime applies to work beyond the new finish. The next day returns to the normal schedule.
- **Office → House rules** opens the live sound meter and table list. Check a guest’s activity, clear a table or set limits for new arrivals. If you need cups, the stock link opens the supplies shelf with cups selected.
- **Café sound** sets what guests hear. Moving calls outside switches current callers to messages. Raising music or allowing louder conversation can send a noise-sensitive guest home early. **Soft** is the default, including on older saves.
- **Settings → Your sound** controls playback on this device. You can set music and café sounds independently while muted. Turning off the café speakers silences music during play and leaves café effects alone. Use the speaker link in Settings to change the rule during service or planning.

## Closing the books

After the last expected walk-in, **Hours → Close early** shows the remaining ticket count, fixed bills and any trays still baking. Choose **Keep open** to stay on the schedule or **Close doors** to stop new arrivals. While you finish service, **Hours → Last orders** opens any remaining guest’s ticket.

Trading profit counts the cost of everything sold or wasted during the shift, alongside wages, rent, interest, advertising and other operating expenses. Cash flow counts the money actually received and paid, including capital purchases, stock deliveries and loan transactions. Expand **How the numbers add up** for the day's payments. On a busy day, selling yesterday’s wholesale order can leave the till fuller even while trading at a loss.

Staff keep the tips on their own tickets. The owner’s tips stay in the till. **Team** shows each worker’s tips during service. See **Finance → Daily ledger → Cash & costs** for the breakdown on a past shift. Older saves keep their original balances, including any tips already booked. This simplified direct tipping model draws on the [US Department of Labor guidance for tipped employees](https://www.dol.gov/agencies/whd/fact-sheets/15-tipped-employees-flsa). The game omits tip pools, payroll taxes and an owner’s salary.

On Sundays, open **Week profit** to compare all seven days. Select a day for that shift’s trading profit and order count. The receipt highlights one recurring problem when it finds a pattern and compares complete weeks from the second Sunday onward.

**Repeat each morning** offers up to three orders based on that day's sales. Check a box to start recurring prep, with the first run on the next morning. Uncheck it before advancing to cancel. Pastries use pantry stock and retail refills are quoted at wholesale. Future receipts let you skip one morning. Change the ongoing target or turn it off under **Bakery** or **Merch**. If the order would run out of stock or cash, the forecast shows the shortfall before you start the next day.

If you repeatedly lose orders to one short ingredient, the receipt can suggest an extra pack **for tomorrow only**. The suggestion needs a compatible menu, a refill target and enough demand to use the pack before it expires. It leaves cash for scheduled bills and missing pickup supplies. The receipt flags any budget overrun. Turning off the morning ingredient delivery cancels this extra, and the ordinary refill target stays unchanged.

## Team pickups

At Tuesday close, a regular who visited that day and gave at least four stars may ask for three of their usual drink each morning through Friday. The café needs to offer takeaway and open by 10 AM. The invitation on the receipt shows the price, ingredient cost and estimated prep time for each collection.

- Check **Book 3 pickups at opening** to accept. The café promises the current price and the guest’s usual adjustments. Other customers will see any later changes to the menu. There is no upfront sale or delivery charge for booking.
- Check **Menu** before opening. The order shows missing supplies, the pack price and any conflict with house rules or hours. You can buy missing packs, adjust your hours or cancel the series. Uncheck **Keep** at closing to cancel the remaining mornings.
- Opening creates a single ticket with a short lead over the first walk-in. It reserves three cups and their ingredients. Start the batch by hand, use quick prep or let staff take it. Prep uses inventory and equipment time. Payment arrives at handoff.
- A declined, timed-out or poorly rated pickup ends the series. Conversation and drink feedback carry forward. The guest’s own group size and seating preference stay the same on later personal visits.

## Reproducible review

Run `node --import tsx tools/shift-audit.mjs` to replay 560 shifts in the simulator without a renderer. Each group uses seeds 23, 42, …, 194, 14 full days, the default shop, Jo Silva covering all hours, automatic ingredient delivery and the first free choice at incidents. Each trial validates its save at every close. The following values are means per shop over two weeks.

| Choices | Closing cash | Trading profit | Expired ingredients at cost | Pastries sold | Mugs sold |
|---|---:|---:|---:|---:|---:|
| Leave the opening stock as is | $2,553.42 | $1,330.05 | $27.86 | 11.9 | 4.0 |
| Accept recurring offers | $3,357.82 | $2,147.53 | $27.44 | 167.2 | 37.8 |
| Feature expiring lots on their last day | $2,730.65 | $1,520.92 | $10.49 | 23.9 | 4.0 |
| Use both | $3,439.38 | $2,232.88 | $10.13 | 178.7 | 39.3 |

These figures describe a specific strategy. Serving more orders changes the random sequence, so the groups can meet different guests. The trial excludes owner wages and active hand preparation. It does not predict a return for another café.

Run `node --import tsx tools/shift-audit.mjs --pickups` for the same staffing and incident choices over five days with 120 seeds, from 23 to 2,284 in steps of 19. Each of the 120 accepting shops served all three pickups. The trial counted payment after any drink credit and excluded tips from pickup receipts.

| Tuesday decision | Mean pickup receipts | Closing cash | Trading profit | Orders lost |
|---|---:|---:|---:|---:|
| Decline | $0.00 | $1,721.16 | $509.98 | 3.91 |
| Accept | $40.65 | $1,738.91 | $527.07 | 3.81 |

### Additional checks

```sh
node --import tsx --test src/sim/opening.test.ts src/sim/preorder.test.ts src/sim/recovery.test.ts src/backroomAdvice.test.ts
node --import tsx --test src/sim/{weekly,extraPack,stockMisses,gratuities}.test.ts
node --import tsx tools/economy/receipt.mjs
node --import tsx tools/closing.mjs
node --import tsx tools/pantry.mjs
node --import tsx tools/preorder.mjs
node --import tsx tools/recovery.mjs
node --import tsx tools/delegation.mjs
node --import tsx --test src/sim/extension.test.ts src/sim/house.test.ts src/management/liveShift.test.ts
node --import tsx tools/live-crew.mjs
node --import tsx tools/live-hours.mjs
node --import tsx tools/policies.mjs
node --import tsx tools/check-in.mjs
node --import tsx tools/audio.mjs
node --import tsx tools/house-music.mjs
```

The browser checks use Chromium and store screenshots locally under `frames/`. They cover the priced opening slip, agreement cancellation, credit terms, staff coverage, service handoffs, mobile touch controls, standing orders, special changes across the inventory book and stockroom, and the saved cash and inventory after advancing.

The live shift check starts at 9:06 AM with one worker on duty, two due later, and five tickets waiting. At each of five screen sizes from 320 × 568 to 1440 × 850 it checks the Office index, roster, quoted pay and cancellation. It then adds an hour, reloads and passes a request back to the team. The music checks use real media playback, test saved levels and mute, and confirm that each listening control is reachable without scrolling even at 568 × 320.
