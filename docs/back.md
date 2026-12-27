# Kitchen and stockroom

Both rooms use a 5 m × 5 m footprint, a 3.5 m ceiling and a central 1.03 m door. The starter kitchen and stockroom share a concrete floor, structural timber, copper and brass fittings, a glazed arched opening and a small exterior canopy. Objects are modeled in metres in Three.js. Furniture and fittings use local coordinates so subassemblies can be placed against any wall. Each room batches static geometry by material and supplies camera collision boxes in `userData.colliders`.

The [photographic study](visual-references.md) informed equipment proportions, ingredient storage and bakery layout. The room viewpoints and furnishing arrangement follow the supplied concept references. Each view renders from actual meshes. The room files contain no reference artwork.

## Running the rooms

The **Receiving desk** lists shortfalls and lots that expire at closing. Choose a line to inspect its shelf. Each dry bin or chilled product also has a physical label. Hover or focus a product to check what's free after waiting tickets. Select the product to see its dated lots, buy packs or set the morning target. A target of zero skips automatic orders. One supplier order covers all the remaining shortfalls on the [regular route](#receiving-orders). The clipboard warns when a purchase would exceed the daily budget including closing bills. It blocks a cash shortfall.

When a lot needs using today, the clipboard can offer **Use … for …**. That link prepares one candidate tray for review. It leaves cash and inventory untouched. It looks for an enabled, profitable recipe with two or fewer pieces available and no batch already baking. The oldest lot must have enough left after waiting tickets. Other ingredients must be available without a purchase. The tray needs at least an hour to sell after baking. These limits only affect suggestions. The player can always choose another recipe.

The [one-day special](trading.md#short-dates-and-specials) is also available from the inventory book. **Feature today** lists a drink until close. **Bake 6 & feature today** starts a tray and lists it. Both keep the posted price and leave permanent specials intact.

Open the **Prep bench** from the workroom, by approaching the worktop in walk mode, or through **Shape by hand** in the bakery book. Select a pastry and up to four trays. Each gesture shapes all six portions on the representative tray. Tap, drag in the indicated direction or use the named action with the keyboard. A partial or reversed stroke resets the shape. Carry the tray to the oven, review the ingredients and push it in. **Bake now** and **Start oven now** skip the gesture. Cash, supplies and equipment change at the same point for both routes.

The clock holds during inspection, shaping and cooling. During service, the clock runs at the oven unless paused. The bell switches the heat off and allows a manual pull for up to fifteen game minutes, capped by closing. The simulation transfers an unattended tray to the rack automatically. Check reserved portions or put an off-menu batch on sale at the cooling rack.

## Receiving orders

At 7 AM, a liter of oat milk costs $3.40 on the 7:30 truck. Need it for the next few orders? A courier can bring it at 7:08 for $8 total. During the **Last oat carton** incident, a supplier already on the block can deliver immediately for the same $8. Declining that offer leaves a choice of the two scheduled services in **Stock**.

| When you order | When it is usable | Delivery terms |
| --- | --- | --- |
| Before opening | During morning prep | Included with the morning order |
| Regular | On the hour or half hour | Order at least ten game minutes ahead. No delivery charge. |
| Courier | Eight game minutes after the next whole-minute mark | Up to three packs of one item per trip, plus $4.60 per trip |
| [Printed goods](merchandise.md#a-first-small-run) during service | At the next opening | Prepaid at wholesale |

The regular truck takes orders until 7:20 for a 7:30 stop. An order at 7:21 goes on the 8 AM truck. A truck that would reach the café at or after closing comes at the next opening. The courier is unavailable when there is too little time. Early closure carries any undelivered packs to the next morning. All these times use the café clock, including when you simulate the hours after the first one.

**Stock** and the **Receiving desk** show the same paid orders. Open the order summary to see individual arrival times. The paper docket beside the twine and the receiving tablet also update. Parcels count toward shelf capacity right away. Ingredients only enter the dated lots at delivery. The available amount excludes supplies reserved by waiting guests or booked bakes. A later delivery can supply a queued tray, freeing more of the current lot for drinks.

Each ingredient has room for twelve packs, counting open stock and incoming orders. A target can cover up to ten. Ten full packs and a partially used pack leave one space for an emergency top-up. The morning order and **Refill all** account for everything already paid. Setting a target to zero keeps purchased stock, including any outstanding deliveries.

After three recorded shifts, check **Stock**, the **Receiving desk** or the individual shelf for refill suggestions. The game checks up to seven completed days. It can suggest one more pack after repeated shortages or a smaller order when dated lots keep expiring. Changing your target gives the café time to try the new amount before it offers another adjustment. A manual target of zero stays off.

In **Ads**, **Review stock** flags the ingredient behind the most missed orders when there is a suggested increase. You can check stock before paying for more traffic. The note shows how much more or less a refill would cost now. **Set target** changes future orders for that ingredient. **Stop refill** keeps the stock you already own. To buy immediately, order packs or use **Refill all**. See the [three-week comparison](trading.md#refill-choices-after-a-representative-hour) for examples in busy and quiet shops.

The game uses whole packs, earlier expiries first and a target level, informed by the BC Cook Articulation Committee’s [inventory procedures](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/basic-inventory-procedures/). Prices, lead times and capacities are gameplay assumptions for a café with a local supplier. The [operations study](research.md) explains the distinction between paying for stock and consuming it.

## Morning bake

**Bakery** shows a two-hour prep shift just before opening. The owner works this shift, so it uses time without increasing staff payroll. The first 15 minutes also preheat the oven. A bake sheet quotes hands-on prep, rest and oven time. There is no need to play through those two hours or watch the proofing clock.

- Each six-piece tray uses real pantry stock. A single prep action covers one to four trays. A flavor or topping adds one minute per tray for each extra. Dough that ferments or chills overnight is assumed to be ready for final shaping.
- The owner can portion cookies while croissants rise. Every load needs enough free rails for the entire bake. The starter oven has four. Convection has six, and the double deck has eight. Service restores speed and a fully worn oven needs service before the next booking.
- A tray still in the oven at opening gets a live timer. Ingredients and wear are already accounted for. It moves to the rack at the bell. Changing the café's hours shifts the whole prep window with it.
- **Morning batches** sets a daily target. The baker starts slow dough first, then fits shorter bakes into available time. The closing slip shows how much fits, what needs supplies, and when any late batch will finish. Uncheck a bake to free its time and pantry stock for one morning. Tomorrow's target stays intact.
- During service, **Book bake** reserves oven space if a supplier still has to arrive. The oven stays empty until delivery. Closing first cancels the waiting bake. The prepaid cartons carry forward to the next morning. Leftover finished pastries and started batches count toward waste.

For example, with a 7 AM opening, four croissant trays take 26 minutes of work, 60 minutes to rise and 24 minutes to bake. They come out at 6:50 AM. A second four-tray load finishes at 7:16 AM. The owner can still use a free interval for one tray of muffins at 6:03 AM, ready by 6:25 AM.

The recipe study used Sally McKenney's [croissants](https://sallysbakingaddiction.com/homemade-croissants/) for overnight lamination and the final room-temperature rise, [country bread](https://sallysbakingaddiction.com/homemade-artisan-bread/) for a 45-minute rest after shaping, [bagels](https://sallysbakingaddiction.com/homemade-bagels/) for a short rest and kettle boil, and [chocolate chip cookies](https://sallysbakingaddiction.com/chewy-chocolate-chip-cookies/) for chilled dough and a 14-minute bake. The game estimates commercial prep rates, groups portions by sheet and compresses cooling. In-service orders use the existing bake times and assume prepared dough is on hand.

Run `node --import tsx --test src/sim/dawnBake.test.ts src/world/backTrayPlan.test.ts` to check the schedule and rack positions. Run `node --import tsx tools/dawn-bake.mjs` for the book, kitchen and closing slip at desktop and phone widths without WebGL.

## Design continuity

Workrooms use the design studio's palette, selected floor pattern, kitchen backsplash, stockroom wall treatment, trim, hardware, mixer enamel, ceramic glazes, greenery and lighting. New tile courses use the same physical scales as the dining room. The starter lease keeps a marble pastry bench and washable concrete slab. Custom counters carry through to the pastry bench, and the stockroom runner can wear the café emblem in the chosen colours. The original tile and wood textures supply the defaults. The equipment locations, service aisle and stainless food-contact fittings stay fixed. Changing a collection leaves order reservations and production times intact.

The lamp profiles reuse the dining room geometry, with a shorter drop over standing work areas. Highlights on metal, glass and glazed ceramics use the local diffuser height, size and light colour. The offline indirect-light bake remains based on the starter fixtures. Plant and rug choices preserve that file's vertex order, so small residual shadows may remain where a fixture is hidden.

## Reference notes

Photo IDs refer to the [bakery](visual-references.md#bakery-and-kitchen) and [store](visual-references.md#stockroom-and-wash) sections in the field guide. The [pastry studies](pastries.md) cover the named bakeries, crust and scoring references.

| Study | Applied detail |
| --- | --- |
| 25-001, 25-020, 25-017 | Keep the portioning surface clear, leave room for rise on a sheet and provide a nearby cooling rack. |
| 07-056, 63-018, 63-036 | Distinguish a sealed storage bin from a folded paper sack. Align print with the curve of a package. |
| 05-029, 24-000, 27-013 | Group bottle families along shelf runs, leave space for hand access and separate fruit from chilled liquids. |

The supplier illustrations are original procedural print designs. Each paper wrap shares the visibility of its bottle, jar or sack, so emptying a shelf also clears its labels. The loading views in `public/art` are camera renders of the Three.js rooms.

## Surface credits

[Poly Haven](https://polyhaven.com/license) and [ambientCG](https://docs.ambientcg.com/license/) release these source assets under CC0. Texture maps were resized and converted to local WebP files in `public/back`. The suffixes d, n and r indicate base color, tangent-space normal and roughness. Roughness came from the green channel of a packed ambient occlusion, roughness and metalness map when available.

| Local map | Source | Creator |
| --- | --- | --- |
| wood | [Dark Wood](https://polyhaven.com/a/dark_wood) | Dimitrios Savva, Dario Barresi, Rico Cilliers |
| plaster | [Plastered Wall 03](https://polyhaven.com/a/plastered_wall_03) | Rob Tuytel |
| concrete | [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) | Dimitrios Savva, Rico Cilliers |
| linen-n | [Rough Linen](https://polyhaven.com/a/rough_linen) | colormass, Rico Cilliers |
| marble-d | [Marble 012](https://ambientcg.com/view?id=Marble012) | ambientCG |
| steel-r | [Metal 032](https://ambientcg.com/view?id=Metal032) | ambientCG |

The [shared café HDR](materials.md) supplies indoor image-based lighting. The remaining ceramic tile, cloth, rug, brushed-steel normal, marble roughness, flour, crumb and leaf maps are original seeded patterns. Recreate them with `node tools/backMaps.mjs`.

## Lighting and inspection

Geometry receives direct light through the window and local light from fixtures. Static contact shadows and diffuse illumination use cosine-weighted hemisphere rays against a triangle scene in [Embree 4](https://www.embree.org/). The baker samples two rectangular windows and globe fixtures, tracks visibility, and integrates two diffuse bounces using each material’s average linear reflectance. Three bytes per vertex store the RGB multipliers. The single-channel format remains available for ambient occlusion alone. Direct sun and specular highlights remain live. Rebuild the lighting after changing static geometry. The baker needs a C++17 compiler, OpenMP and the Embree 4 development library, and accepts `EMBREE_INCLUDE` and `EMBREE_LIBRARY` for nonstandard installation paths. The game uses the committed binary data and runs without those native dependencies.

~~~sh
node --import tsx tools/bakeBack.mts
node --import tsx --test src/world/back*.test.ts tools/bakeBounce.test.ts
~~~

For a quick visual check with a local bare-three checkout, set `BARE_THREE` to its folder and run from the repository root.

~~~sh
ROOM=kitchen node --import tsx "$BARE_THREE/bin/shot.mjs" tools/backPreview.mts kitchen.png 960 540 --backend=hq --three=core --tm=aces --exposure=1.05
ROOM=stock node --import tsx "$BARE_THREE/bin/shot.mjs" tools/backPreview.mts stock.png 960 540 --backend=hq --three=core --tm=aces --exposure=1.05
~~~

The optional `EYE` and `TARGET` variables accept comma-separated XYZ values in metres. Set `DELIVERIES=1` in a stockroom preview to put an express carton, a regular delivery and a mug order on the actual desk pad.

~~~sh
ROOM=stock DELIVERIES=1 EYE=-.59,1.222,-1.788 TARGET=-.595,.962,-1.916 node --import tsx "$BARE_THREE/bin/shot.mjs" tools/backPreview.mts docket.png 814 458 --backend=hq --three=core --tm=aces --exposure=1.05
~~~

## Interaction checks and visual studies

Run `FRAMES=frames/refills node --import tsx tools/refill-review.mjs` to replay a busy second week, change targets from all three views and reload. Run these commands from the repository root. The first check covers the physical models, stock advice, keyboard and pointer work, and narrow layouts. The browser smoke test uses a production build, a real supply order, a custom recipe and an open shift. Set `RESTORE=1` to include a WebGL loss and recovery.

~~~sh
node --import tsx --test --test-concurrency=2 src/world/back*.test.ts src/world/places.test.ts src/backroomAdvice.test.ts src/backroom.test.mjs
node --import tsx --test src/sim/{deliveries,incidents,production,opening}.test.ts src/management/shelves.test.ts
node --import tsx tools/deliveries.mjs
node --import tsx tools/pantry.mjs
node --import tsx tools/situations.mjs
npm run build
WEBGL=1 node --import tsx tools/workrooms.mjs
~~~

For faster render comparisons, reuse a room for a series of camera views. A baking argument gives the recipe, progress from 0 to 1, optional flavour and topping. Use `DESIGN` for a design collection and `STOCK` for ingredient views. Omit `FAST` to use the standard materials.

~~~sh
FAST=1 DESIGN=mill OUT=frames/proof node tools/bench-study.mjs room croissant:.62 bun:1 cookie:.55:matcha:chips bread:.26 scone:.48 tart:.49:matcha:cream
FAST=1 STOCK=1 DESIGN=boulevard OUT=frames/pantry node tools/bench-study.mjs room beans matcha syrup milk butter
STILLS=1 NATIVE=1 W=1336 H=802 node tools/check.mjs stock kitchen
~~~
