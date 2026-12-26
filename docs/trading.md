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

## Closing the books

Trading profit counts the cost of everything sold or wasted during the shift, alongside wages, rent, interest, advertising and other operating expenses. Cash flow counts the money actually received and paid, including capital purchases, stock deliveries and loan transactions. Expand **How the numbers add up** for the day's payments. On a busy day, selling yesterday’s wholesale order can leave the till fuller even while trading at a loss.

**Repeat each morning** offers up to three orders based on that day's sales. Check a box to start recurring prep, with the first run on the next morning. Uncheck it before advancing to cancel. Pastries use pantry stock and retail refills are quoted at wholesale. Future receipts let you skip one morning. Change the ongoing target or turn it off under **Bakery** or **Merch**. If the order would run out of stock or cash, the forecast shows the shortfall before you start the next day.

## Reproducible review

Run `node --import tsx tools/shift-audit.mjs` to replay 560 shifts in the simulator without a renderer. Each group uses seeds 23, 42, …, 194, 14 full days, the default shop, Jo Silva covering all hours, automatic ingredient delivery and the first free choice at incidents. Each trial validates its save at every close. The following values are means per shop over two weeks.

| Choices | Closing cash | Trading profit | Expired ingredients at cost | Pastries sold | Mugs sold |
|---|---:|---:|---:|---:|---:|
| Leave the opening stock as is | $2,920.83 | $1,697.46 | $27.86 | 11.9 | 4.0 |
| Accept recurring offers | $3,807.98 | $2,597.69 | $27.44 | 167.2 | 37.8 |
| Feature expiring lots on their last day | $3,101.54 | $1,891.81 | $10.49 | 23.9 | 4.0 |
| Use both | $3,884.79 | $2,678.30 | $10.13 | 178.7 | 39.3 |

These figures describe a specific strategy. Serving more orders changes the random sequence, so the groups can meet different guests. The trial excludes owner wages and active hand preparation. It does not predict a return for another café.

### Additional checks

```sh
node --import tsx --test src/sim/opening.test.ts src/sim/recovery.test.ts src/backroomAdvice.test.ts
node --import tsx tools/closing.mjs
node --import tsx tools/pantry.mjs
node --import tsx tools/recovery.mjs
node --import tsx tools/delegation.mjs
```

The browser checks use Chromium and store screenshots locally under `frames/`. They cover the priced opening slip, agreement cancellation, credit terms, staff coverage, service handoffs, mobile touch controls, standing orders, special changes across the inventory book and stockroom, and the saved cash and inventory after advancing.
