# Bread on the service counter

In the room designer, open **Counter display → Bar shelves**. Choose **Bakehouse** for baskets and wrapped loaves, or **Bagel shop** for four lined bins. The Mill and Archive collections start with those arrangements. Every other palette can use them too. An earlier Archive drawing keeps its saved Library shelves.

The small signs describe how each sample is made. The shop name, emblem, lettering, paper, ink, motif, timber and hardware follow the design. The kitchen's flour stencil also marks the country loaf at the top of each basket. The display fits on the guest half of the worktop and leaves the employee side open for wrapping.

The tasting samples are decoration. They have no price and consume no inventory. Use [Bakery](pastries.md) to list and bake products. The separate six-tray glass case shows prices, removes reserved portions and marks sold-out trays.

## Reference notes

The [photo index](interior-sources.json) saves source pages and individual image URLs. No reference photograph or concept image is used as a game texture.

| Study | Photos | Detail translated into Three.js |
|---|---|---|
| [La Farm Bakery](https://lafarmbakery.com/our-story) | `farmstory-07`, `farm-00`, `farm12-00` | Woven rims, clustered loaves of different heights, narrow timber bays, stamped flour and paper sleeves |
| [London Bagel Museum](https://www.londonbagelmuseum.com/brand/london-bagel-museum.html) | `lbm-09`, `lbm-13` | Dark joinery, merchandise grouped in bays, individual cards angled towards the customer |
| [TheSmartLocal’s visit](https://thesmartlocal.kr/london-bagel-museum/) | `london-07`, `london-08`, `london-09` | Uneven hand-rolled rings, deep caramelisation around the hole and scattered toppings |

## Reproduce the checks

Run these commands from the repository root. The study loads the shelf geometry, baked light and local materials in Chromium. Set `CHROME` to the browser executable if needed. `SERVICE=1` adds the real fixtures, espresso machine and retail case, bakes both bread lines and checks how the case looks after stock runs out. These close studies omit the rest of the café.

```sh
THEME=archive node tools/check-shelves.mjs wall counter tongs staff
THEME=mill node tools/check-shelves.mjs wall counter flour staff
FAST=1 THEME=mill SHOP='Bread & Vine' LOGO=monogram node tools/check-shelves.mjs flour
FAST=1 SERVICE=1 THEME=archive node tools/check-shelves.mjs service barista case sold
node --import tsx --test src/world/{larder,shelfArrangement,shelfGoods,pastryBread,retailPlan}.test.ts src/sim/bread.test.ts
```

`node --import tsx tools/shelfMaps.mts` regenerates the wicker and seeded crust WebPs offline. Cards and flour stencils remain editable at runtime. For geometry changes, use bare-three with Embree and rebake only the affected arrangements.

```sh
SHELVING=bakery,bagels bare-three tools/bakeShelves.mts /tmp/shelves.png 32 32 --backend=hq --three=core --fresh=1
```
