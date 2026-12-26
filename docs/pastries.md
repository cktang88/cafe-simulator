# Bakery studies

The gallery identifiers below point to the original pages and individual photographs in [the reference index](interior-sources.json). The photographs stay outside the rendered game.

| Source | Reference identifiers | Observations used in the meshes |
|---|---|---|
| [La Farm Bakery](https://lafarmbakery.com/) | `farm-00`, `farm2-01`, `farmstory-04`, `farmstory-06`, `farmstory-09` | Batches differ in crust colour, rise and shape. Deep slashes frame a flour stencil on country loaves. |
| [Tatte Bakery & Café](https://tattebakery.com/) | `tatte-08` | Pale sheets pick up scattered flakes and shadows. The silhouette and exposed crumb have to read through case glass. |
| [London Bagel Museum](https://thesmartlocal.kr/london-bagel-museum/) | `london-07`, `london-11`, `london-13` | The bagel seam cuts diagonally across the ring. Fruit sinks into soft dough. Colour varies around inclusions. |
| [Poly Haven](https://polyhaven.com/a/croissant) | [Local CC0 croissant scan and artists](materials.md) | Laminated seams, uneven rolled ends and caramelisation. The WebGL tray, shelf and plated models use the same scan. |

## Two bread lines

Use **Bakery** to list Sesame bagel or Country loaf and bake six pieces. **New bake** allows a plain bagel or a seeded loaf, with sesame available as a bakery topping. The default recipes start off the menu. The player’s emblem appears as flour on the loaf.

| Item | Measured supplies for six | Standard oven time | Cost per piece | Suggested price |
|---|---|---|---|---|
| Sesame bagel | 468 g wheat mix, 24 g sugar, 30 g sesame | 22 min | $0.33 | $3.75 |
| Plain bagel | 468 g wheat mix, 24 g sugar | 22 min | $0.26 | $3.25 |
| Country loaf | 792 g wheat mix | 34 min | $0.42 | $5.00 |

The [bagel](https://sallysbakingaddiction.com/homemade-bagels/) and [artisan bread](https://sallysbakingaddiction.com/homemade-artisan-bread/) formulas informed the portion sizes. The game uses a slightly larger ring and a smaller individual loaf. These are gameplay estimates. The supplier carries 2 kg bags of wheat flour with dried starter and salt, plus 250 g packs of black and white sesame. Tap water is included in running the café. The [prep bench](back.md#running-the-rooms) lets the player stretch bagel rings and score the country loaves. Dough resting and kettle work run automatically. Oven upgrades affect the displayed bake time.

Older backups gain the two dry ingredients when both are absent and there are no bread recipes. The migration preserves the player’s cash, current orders and custom names. When the recipe book is full or a name is already in use, the matching starter item is skipped. The bases remain available through **New bake**.

## Shaping tools

The tools in `src/world/backTools.ts` and `src/world/backDispenser.ts` are original meshes with stainless steel, brass and [walnut](materials.md) finishes. These references informed their construction and timing. No supplier graphics are displayed in the game.

| Reference | Applied detail |
| --- | --- |
| [How to score bread dough](https://www.kingarthurbaking.com/blog/2017/08/04/scoring-bread-dough), [walnut lame](https://shop.kingarthurbaking.com/items/black-walnut-lame) | A thin blade cuts the curved crown, lifts and begins a second pass beside the flour stencil. |
| [Scones](https://www.kingarthurbaking.com/recipes/scones-recipe), [bench knife](https://shop.kingarthurbaking.com/items/bench-knife) | A riveted grip covers the steel blade. Three cuts divide the round into six portions. The blade is wide enough for a 25 cm round. The wedges pull apart for browning. |
| [Cookie pressing](https://www.kingarthurbaking.com/blog/2015/12/18/stamp-cookies), [cookie stamps](https://shop.kingarthurbaking.com/items/holiday-cheer-cookie-stamps-set), [brown butter dough](https://www.kingarthurbaking.com/recipes/brown-butter-stamp-cookies-recipe) | A turned handle presses a flat plate onto the scoops. Its plain face accommodates the player's chips or nuts. |
| [Piston funnel dimensions](https://www.webstaurantstore.com/de-buyer-3353-kwik-08-qt-stainless-steel-piston-funnel-with-black-handle/904335300.html), [trigger bar](https://www.webstaurantstore.com/choice-7-1-4-stainless-steel-confectionery-dispenser-funnel/407SSCF7.html), [portion control](https://www.belshaw.com/products/type-k-pancake-dispenser) | A 15 cm hopper follows the moulds. The trigger cuts flow during travel. The fill surface drops with the cube root of the volume remaining in the cone. Batter colour comes from the selected recipe. |

## Geometry and checks

At the bench a single reversible gesture works the batch. The tool follows one piece or the front row. The rest of the sheet follows the same motion. A tap plays the remaining stroke in less than a second on supported devices. Software rendering and reduced motion jump directly to the completed shape. A laminated sheet curls according to strip length and thickness. Buns turn up on their cut faces. A scoring stroke exposes the interior of each loaf beneath the flour stencil. Cookies flatten at constant volume. Batter fills a row of moulds while the shells remain still. An instanced layer carries heat-safe inclusions. Cold toppings wait until the tray comes out of the oven. A small contact map follows the geometry on the parchment. The six pieces, moulds, toppings and parchment take at most four draws together. The visible tool adds two draws during the stroke.

The three detail levels share the recipe in `src/world/pastryBases.ts` and `src/world/pastryFinish.ts`. A small height field seats toppings on the deformed crust. In the kitchen, every occupied design uses an instanced batch for dough and up to one more for extras. This keeps chips dark while the dough starts pale and rises. Fresh toppings appear after the tray comes out. Selling a piece leaves the transforms of its neighbours alone.

Run `node --import tsx tools/check-pastry.ts --all` to exercise 900 combinations each in the oven, on the rack, on the shelf and in the plated preview. This uses a procedural croissant when WebGL assets are unavailable.

Run `FAST=1 OUT=frames/pastry node tools/pastry-study.mjs tray sheet baked cookie display` for a small WebGL comparison using the game renderer, lights and local scan. Omit `FAST` for the standard materials. Use `rack`, `custom`, `stage`, `croissant` or `goods` for the other angles. Set `CHROME` if the Chromium binary differs from `/usr/bin/chromium`. These studies frame just the selected subjects, so room bounce, nearby equipment and framing differ from the full kitchen.

Run `node tools/catalog.mjs bagel bagel-plain bread bread-sesame` to regenerate the transparent menu assets from the products in Three.js. The static loaf image leaves space for the live emblem. For visual checks use `FAST=1 OUT=frames/bread node tools/pastry-study.mjs bagel bread flour proofed bagels loaves`. The flour study compares three logos, and the tray views exercise the stock and sales models.
