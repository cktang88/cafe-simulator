# The cashier’s side of the bar

The service counter has three working areas. Espresso, rinsing and milk live on the left. The center stays clear for handoff. On the right, a thermal printer, folded pastry bags and bell sit within reach of the till beside the glass case. A short cable passes through the worktop behind the printer. The mark and lettering on the paper follow the player’s shop.

The register shows shop hours between sales. During a sale it follows the ticket selected at the counter or in first-person mode. The order's original quantities and prices stay on the display when the menu changes. The screen lists oat milk and extra-shot charges separately. A [pickup discount](guests.md#at-pickup) adds a negative line and immediately changes the amount due. A completed order disappears when the guest leaves. Only the screen is live, so a new selection can use the cached room and shadows.

## Handling a line

Press **A** to acknowledge the waiting line, even during a pour. Each party still needs a turn at the card reader. A guest can tap their card during extraction. If you’re grinding, steaming or finishing a drink, the payment waits for a free moment. This also works in reverse. With several guests already in checkout, the bar leaves those moments free for the register. A second worker can take payment independently while the first makes a drink.

The register model uses about 28 seconds between simple orders and adds time for substitutions, larger parties and extra items. It reserves about six seconds of that interval for the owner’s hands. These are game timings and are independent of playback speed. A guest who has been acknowledged stays for the order. A long line can still deter someone new at the door.

## Paying at the reader

Watch the front of the queue when you take several orders together. Each customer steps up, turns toward the screen, extends a phone over the reader and withdraws it before moving on. The phone changes from its ordinary screen to the wallet during the gesture. The simulation records each payment once, independently of the animation. At high playback speed the third tap can be visible about two seconds after the corresponding transaction.

The reader’s proportions follow the [83 mm square SumUp Solo](https://www.sumup.com/en-gb/solo-card-reader/). The [Square countertop reader](https://squareup.com/us/en/hardware/contactless-chip-reader) informed the base. [Visa’s card and phone photographs](https://usa.visa.com/pay-with-visa/contactless-payments/contactless-payments.html) show the working distance, about one to two inches. [Apple’s payment instructions](https://support.apple.com/en-us/102626) place the top of the phone closest to the reader. The phone and reader in the game use original geometry.

Run `node tools/people/check-pay.mjs` to measure the hands, phone, line of sight and clearance through the tap. The 208-customer study sampled eight poses per person. At the closest point the phone was about 35 mm from the reader, with at least 18 mm of finger clearance. Use `MODE=tap FAST=1 node tools/people/till-study.mjs` for the rendered study.

## Choosing a pastry or a special

Point at a cake stand to open the bakery or at the little specials board to edit the menu. Both faces show the first available special at its current price. When the last portion sells or an ingredient runs out, the board switches to the next special, then to the shop hours.

The glass case has six trays with up to four portions each. The case shares stock with the two cake stands by the register. For example, the opening batch of six croissants puts four on a lined tray and two under a dome. The last croissant stays in the case. A sold-out design keeps its ticket while space permits. The empty bays hold tongs, plates, sleeves or cartons in the shop’s colors.

Two orders fit along the customer edge, with a third space on the staff side. Takeaway carriers have pressed pockets sized to the cup bases. A dine-in order of two espressos gets demitasse saucers and a lined tray. Milk art and iced drink colors follow the recipe through pickup.

## Reference photographs

The [interior source index](interior-sources.json) records the original page and image URLs. These images informed spacing and equipment choices. All cashier objects are Three.js geometry with procedurally printed paper.

| Photograph | Detail carried into the shop |
| --- | --- |
| [Tatte](https://tattebakery.com/) · `tatte-10` | Keep a clear landing surface between the stacked cups and the register. |
| [Tatte](https://tattebakery.com/) · `tatte-08` | Cluster pastry designs at different heights and tuck packages below them. |
| [Elegy Germantown](https://www.elegycoffee.com/pages/germantown) · `german-00` | Collect takeaway supplies beside dark equipment in small groups. |
| [La Farm West Cary](https://lafarmbakery.com/bakeries-and-cafes/nc-west-cary) · `farm14-00` | Angle the cashier display away from the pastry glass while leaving the case visible. |
| [La Farm Bakery](https://lafarmbakery.com/our-story) · `farmstory-07` | Pair a narrow handwritten sign with baked goods and repeated shop stamps. |
| [London Bagel Museum](https://thesmartlocal.kr/london-bagel-museum/) · `london-06` | Keep packaging within arm’s reach and repeat the ink and paper across the display. |
| [London Bagel Museum](https://www.londonbagelmuseum.com/brand/london-bagel-museum.html) · `lbm-10` and [tray detail](https://thesmartlocal.kr/london-bagel-museum/) · `london-07` | Set compact price cards on timber lips and keep rows of the same bake together. |

## Material and camera checks

The [wood scan](materials.md) wraps onto the rounded lip. A single generated texture stores marks left by cups, the direction of wiping and damp spots near the rinser. In the worktop shader the normal map bends the eye ray toward the window walls and individual pendant bulbs. The highlight width follows surface roughness. These are local approximations and do not include reflected people.

From the project root, rebuild the wear texture with `node --import tsx tools/counterMaps.mts`. Use `node tools/check-counter.mjs desk bell print idle sale` to photograph close-ups. Set `FAST=1` for the software material path, `SHADE=1` to reduce direct sun, or `THEME=canopy` for terrazzo. The sale shot reuses the idle room to catch a frozen display. The full room can be checked with `FAST=1 node tools/light-study.mjs 7 12 21`.

Use `BAKERY=1 FAST=1 node tools/check-counter.mjs cloche cloche-guest till case` for both sides of the pastry display. The domes use the shop’s window positions, pendant centers and bulb tint to approximate reflections. The lightweight handoff study runs with `FAST=1 node tools/check-counter.mjs pass-three pass-carrier pass-tray pass-latte pass-iced`.
