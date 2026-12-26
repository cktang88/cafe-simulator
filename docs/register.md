# The cashier’s side of the bar

The service counter has three working areas. Espresso, rinsing and milk live on the left. The center stays clear for handoff. On the right, a thermal printer, folded pastry bags and bell sit within reach of the till beside the glass case. A short cable passes through the worktop behind the printer. The mark and lettering on the paper follow the player’s shop.

The register shows shop hours between sales. During a sale it follows the ticket selected at the counter or in first-person mode. The order's original quantities and prices stay on the display when the menu changes. The screen lists oat milk and extra-shot charges separately. A [pickup discount](guests.md#at-pickup) adds a negative line and immediately changes the amount due. A completed order disappears when the guest leaves. Only the screen is live, so a new selection can use the cached room and shadows.

## Reference photographs

The [interior source index](interior-sources.json) records the original page and image URLs. These images informed spacing and equipment choices. All cashier objects are Three.js geometry with procedurally printed paper.

| Photograph | Detail carried into the shop |
| --- | --- |
| [Tatte](https://tattebakery.com/) · `tatte-10` | Keep a clear landing surface between the stacked cups and the register. |
| [Elegy Germantown](https://www.elegycoffee.com/pages/germantown) · `german-00` | Collect takeaway supplies beside dark equipment in small groups. |
| [La Farm West Cary](https://lafarmbakery.com/bakeries-and-cafes/nc-west-cary) · `farm14-00` | Angle the cashier display away from the pastry glass while leaving the case visible. |
| [London Bagel Museum](https://thesmartlocal.kr/london-bagel-museum/) · `london-06` | Keep packaging within arm’s reach and repeat the ink and paper across the display. |

## Material and camera checks

The [wood scan](materials.md) wraps onto the rounded lip. A single generated texture stores marks left by cups, the direction of wiping and damp spots near the rinser. In the worktop shader the normal map bends the eye ray toward the window walls and individual pendant bulbs. The highlight width follows surface roughness. These are local approximations and do not include reflected people.

From the project root, rebuild the wear texture with `node --import tsx tools/counterMaps.mts`. Use `node tools/check-counter.mjs desk bell print idle sale` to photograph close-ups. Set `FAST=1` for the software material path, `SHADE=1` to reduce direct sun, or `THEME=canopy` for terrazzo. The sale shot reuses the idle room to catch a frozen display. The full room can be checked with `FAST=1 node tools/light-study.mjs 7 12 21`.
