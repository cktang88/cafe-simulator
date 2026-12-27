# The shop within the café

## A first small run

Open **Merch**, choose **Design item**, and try a dark tee with the **Label** print. Choose **Paper** ink for a light impression. Drag the model to check the collar and back or focus it and use the arrow keys. Compare the price with the unit cost and the amount left per sale. List the piece first or add a sample to the order. Pre-opening purchases are ready for the first guest. Orders made during service go to the local print shop and arrive at the next opening.

The mark, lettering and ink come from the shop. A stock design can use a symbol on a cup, a name on a cap and an illustrated ticket on a bag. Three print sizes and a separate product color and ink are available. A contrasting ground keeps a pale logo visible on pale fabric. The room supplies typography and ornament when a print is made. After redecorating, **Match room** lets the owner update a design once the last piece has sold. While pieces are on the shelf, in print or on a customer’s ticket, the artwork and color are fixed. Select **Create variation** to start a fresh run. The original edition keeps its stock and sales history.

The drawing on the wholesale slip shows the actual wall from the aisle. Three deeper bays accept caps and drinkware, and two ledges hold smaller goods. One tee and one bag can hang at a time. When two tees are stocked, the newest custom one normally takes the hanger. A special has priority. **Spotlight** puts one house pick first and adds a brass tag at its price. It uses no menu star.

Quantities in the back are sellable at the counter. Waiting tickets reserve real pieces. Guests cannot buy those pieces twice, and the drawing and rack follow the remaining unreserved stock. When the last sample sells, another design or packaging takes its place. The house pick returns on restock. Taking that item off sale clears the pick. **Morning refill** buys up to a target total each day, including spare units kept in the back and paid orders already in print. The shared stockroom fits 120 merchandise pieces, with up to 100 of any design. The [receiving docket](back.md#receiving-orders) shows the next drop.

## Sources and interpretation

- [Elegy Coffee, Wedgewood-Houston](https://www.elegycoffee.com/pages/weho) shows a wall of spaced garments, bands of bottles and mugs, caps in deeper cubbies and plants above. Compare `weho-01` and `east-03` in the [interior study](interior-study.md). Leave breathing room around one hanging sample. Put a smaller version of the same artwork on the receipt-size graphics.
- [London Bagel Museum](https://www.londonbagelmuseum.com/brand/london-bagel-museum.html) and the [visitor photos](https://thesmartlocal.kr/london-bagel-museum/) show a hierarchy of framed art, clustered souvenirs and small prices at the shelf edge. Compare `lbm-09`, `lbm-10` and `lbm-13`. The printed tickets share the room’s type, paper and hardware. A reversed ticket distinguishes the house pick.
- [Verve’s goods](https://www.vervecoffee.com/collections/goods) provided a check on assortment. The [operations notes](research.md) explain how retail stock affects cash and profit.
- The [photograph index](visual-references.md#retail-and-identity) documents independent shop displays including `00-042`, a shelf along a queue, and `13-025`, matching goods and a price stand. Players can reach their wholesale order book directly from the gift wall.

The dimensions, capacities, cost and attention multipliers are game assumptions. The physical rack, wholesale slip and guest simulation share one plan. A displayed item has normal visibility. A house pick has a 1.25 weight, while a product available only by request has a 0.68 weight. These weights affect gift choice and impulse purchases. A visitor’s best visible affordable option affects their initial interest in shopping. The invitation has no effect on stock reservations or price tolerance.

All game geometry is built in Three.js. Screen prints, the interactive preview and outlines in the menu book use the same original vector plates. The reference photographs remain outside the game bundle.

## Verification

Run the following from the repository root with project dependencies installed. The render checks default to Chromium at `/usr/bin/chromium` and accept `CHROME` to change the executable.

```sh
node --import tsx --test src/sim/{merchandising,merchPrint,demand}.test.ts src/world/{retailPlan,retail,merch}.test.ts
WEBGL=1 node --import tsx tools/merch-book.mjs
node tools/check-merch.mjs
RACK=1 WALK=1 node tools/check-merch.mjs
```

The browser check exercises draft recovery, purchase, creating a new edition beside a locked run, switching the house pick, back stock and delisting at seven screen sizes. The isolated renderer produces a 24-model proof and a comparison of WebGL with the walking renderer at the same camera. Look for readable prices at hand distance, contact with the shelf, one marked design, and a neighboring product moving into the vacated bay.
