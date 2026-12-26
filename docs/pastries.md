# Bakery studies

The gallery identifiers below point to the original pages and individual photographs in [the reference index](interior-sources.json). The photographs stay outside the rendered game.

| Source | Reference identifiers | Observations used in the meshes |
|---|---|---|
| [La Farm Bakery](https://lafarmbakery.com/) | `farm-00`, `farm2-01`, `farmstory-06` | Closely grouped batches still differ visibly in crust colour, rise and shape. |
| [Tatte Bakery & Café](https://tattebakery.com/) | `tatte-08` | Pale sheets pick up scattered flakes and shadows. The silhouette and exposed crumb have to read through case glass. |
| [London Bagel Museum](https://thesmartlocal.kr/london-bagel-museum/) | `london-07`, `london-11` | Fruit sinks into soft dough. Surface colour varies around inclusions. |
| [Poly Haven](https://polyhaven.com/a/croissant) | [Local CC0 croissant scan and artists](materials.md) | Laminated seams, uneven rolled ends and caramelisation. The WebGL tray, shelf and plated models use the same scan. |

## Geometry and checks

The three detail levels share the recipe in `src/world/pastryBases.ts` and `src/world/pastryFinish.ts`. A small height field seats toppings on the deformed crust. In the kitchen, every occupied design uses an instanced batch for dough and up to one more for extras. This keeps chips dark while the dough starts pale and rises. Fresh toppings appear after the tray comes out. Selling a piece leaves the transforms of its neighbours alone.

Run `node --import tsx tools/check-pastry.ts --all` to exercise 640 combinations each in the oven, on the rack, on the shelf and in the plated preview. This uses a procedural croissant when WebGL assets are unavailable.

Run `FAST=1 OUT=frames/pastry node tools/pastry-study.mjs tray sheet baked cookie display` for a small WebGL comparison using the game renderer, lights and local scan. Omit `FAST` for the standard materials. Use `rack`, `custom`, `stage`, `croissant` or `goods` for the other angles. Set `CHROME` if the Chromium binary differs from `/usr/bin/chromium`. These studies frame just the selected subjects, so room bounce, nearby equipment and framing differ from the full kitchen.
