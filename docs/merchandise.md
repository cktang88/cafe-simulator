# The shop within the café

## A first small run

Open **Merch**, choose **Design item**, and try a dark tee with the **Label** print. Choose **Paper** ink for a light impression. Drag the model to check the collar and back or focus it and use the arrow keys. Compare the price with the unit cost and the amount left per sale. List the piece first or add a sample to the order. Pre-opening purchases are ready for the first guest. Orders made during service go to the local print shop and arrive at the next opening.

The starter mugs follow the name and logo you choose in setup. Try the symbol on a travel cup, your name on a cap or a printed label on a tote. Pick a size, product color and ink. A contrasting ground keeps pale ink visible on light fabric. **Match room** picks up the current lettering and ornament for a new or editable design. Select **Create variation** to change the color or artwork while you still have pieces to sell.

## Changing the shop logo

Stock on hand, paid print orders and gifts waiting for pickup keep their original design. The menu thumbnail, the model in the editor and the display use the same artwork. A rename leaves a symbol alone if it still looks the same. A change in the shop color leaves custom ink alone.

Open any item marked **Previous print** in **Merch**. Compare the two prints on the order slip. Choose **Previous** to keep ordering that edition. Choose **Current** to use the new mark. You’ll see the listing, price and wholesale total before paying. A fresh run gets its own listing. A matching design already in the book keeps its current price and menu switch. Both editions can sell side by side.

![The wholesale slip compares the two logos, amount due and optional morning refill](studies/prints.webp)

For example, three new mugs at $7 each cost $21 today. Four mugs with the old mark are still worth four sales. **Move morning refill** transfers a standing order to the new run if it doesn’t have one yet. Otherwise the earlier order stays in force. The old print remains available after it sells through while both designs are in the book. To retire it, turn off its refill, finish all tickets and delete the empty item in the editor.

## Shelves and reservations

The drawing on the wholesale slip shows the actual wall from the aisle. Three deeper bays accept caps and drinkware, and two ledges hold smaller goods. One tee and one bag can hang at a time. When two tees are stocked, the newest custom one normally takes the hanger. A special has priority. **Spotlight** puts one house pick first and adds a brass tag at its price. It uses no menu star.

![A Three.js render of the shop wall with Night Train mugs on the lower left and Honey and Oak mugs above the caps](studies/retail.webp)

Quantities in the back are sellable at the counter. Waiting tickets reserve real pieces. Guests cannot buy those pieces twice, and the drawing and rack follow the remaining unreserved stock. When the last sample sells, another design or packaging takes its place. The house pick returns on restock. Taking that item off sale clears the pick. **Morning refill** buys up to a target total each day, including spare units kept in the back and paid orders already in print. The shared stockroom fits 120 merchandise pieces, with up to 100 of any design. The [receiving docket](back.md#receiving-orders) shows the next drop.

**Reserved** includes merchandise being wrapped or waiting for collection. Its space stays reserved until handoff. If someone cancels before pickup, the shop returns sealed gifts to the shelf and refunds any payment. Prepared food and drinks on that ticket count toward waste. A successfully collected gift records its original edition in the sales log.

## Sources and interpretation

- [Elegy Coffee, Wedgewood-Houston](https://www.elegycoffee.com/pages/weho) shows a wall of spaced garments, bands of bottles and mugs, caps in deeper cubbies and plants above. Compare `weho-01` and `east-03` in the [interior study](interior-study.md). Leave breathing room around one hanging sample. Put a smaller version of the same artwork on the receipt-size graphics.
- [London Bagel Museum](https://www.londonbagelmuseum.com/brand/london-bagel-museum.html) and the [visitor photos](https://thesmartlocal.kr/london-bagel-museum/) show a hierarchy of framed art, clustered souvenirs and small prices at the shelf edge. Compare `lbm-09`, `lbm-10` and `lbm-13`. The printed tickets share the room’s type, paper and hardware. A reversed ticket distinguishes the house pick.
- [Verve’s goods](https://www.vervecoffee.com/collections/goods) provided a check on assortment. The [operations notes](research.md) explain how retail stock affects cash and profit.
- The [photograph index](visual-references.md#retail-and-identity) documents independent shop displays including `00-042`, a shelf along a queue, and `13-025`, matching goods and a price stand. Players can reach their wholesale order book directly from the gift wall.

The dimensions, capacities, cost and attention multipliers are game assumptions. The physical rack, wholesale slip and guest simulation share one plan. A displayed item has normal visibility. A house pick has a 1.25 weight, while a product available only by request has a 0.68 weight. These weights affect gift choice and impulse purchases. A visitor’s best visible affordable option affects their initial interest in shopping. The invitation has no effect on stock reservations or price tolerance.

All game geometry is built in Three.js. Screen prints, the interactive preview and outlines in the menu book use the same original vector plates. The tee has a hanging sleeve, collar label and paper swing tag. The tote loops rest over a peg. Coffee pouches on the upper ledge are display props with folded sides, wire ties, gas valves and paper labels. The back shelves use simpler geometry. The reference photographs remain outside the game bundle.

## Verification

Run the following from the repository root with project dependencies installed. The render checks default to Chromium at `/usr/bin/chromium` and accept `CHROME` to change the executable.

```sh
node --import tsx --test src/sim/{merchandising,merchPrint,merchRuns,merchReturns,reprint,demand}.test.ts src/world/{retailPlan,retail,retailRoast,merch}.test.ts
node --import tsx tools/reprint.mjs
WEBGL=1 node --import tsx tools/merch-book.mjs
node tools/check-merch.mjs
RACK=1 WALK=1 node tools/check-merch.mjs
RACK=1 PROOFS=1 VIEWS=spotlight,editions,bags,shirt,tote node tools/check-merch.mjs
```

The two browser checks cover draft recovery, print comparison, paid orders, standing refills, reloading, switching the house pick, back stock and delisting at seven screen sizes. The isolated renderer produces a 24-model proof and a comparison of WebGL with the walking renderer at the same camera. Look for readable prices at hand distance, contact with the shelf, one marked design, and a neighboring product moving into the vacated bay.
