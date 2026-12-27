# From register to pickup

![Eight real-time Three.js views of the café crew preparing a check](studies/staff.webp)

During service, choose **Watch bar** or press **V**. The camera follows the station working on the selected ticket. If that customer is still in line, it shows a drink in progress. Select another ticket to follow its preparation, or pause for a closer look. Choose **Counter**, press **V** again or press **Esc** to face the guests.

The room follows the active step for each member of staff. A pump, tea basket, filter or blender can run while the operator starts another cup. A free cashier can box a croissant during extraction. Working alone, the barista reserves it before moving to the drinks. Taking payment takes priority over helping at the display. A free all-rounder already at the rear bench can help on a cold-drink ticket. The lead still owns the check, and the helper is available for the next assignment. See the [equipment guide](bar.md) for the machine capacities and timings.

See [Running a shift away from the counter](queue-replay.md) for solo payments, staffing costs and pickup deadlines.

## What to watch

- The cashier reads the tilted register and taps two rows. At the pastry case, spring tongs reach the tray stocked with the ordered bake. The food clears the shelf before it comes down to the plate or paper carton.
- A chilled drink starts with an empty rolled-rim glass and the guest’s printed check. A steamed drink starts with the measured portion from the cooler’s whole or oat milk bottle. A cortado uses a smaller pitcher.
- The grinder holds the basket on its fork. At the group, one hand steadies the walnut handle while the other taps the key. Each active group has its own shot and receiving cup.
- At the wand, the operator steadies the steel jug by its handle, touches the steam valve and watches the surface. The pitcher rises for a smaller measure. Cappuccino foam takes more space than a flat white’s. The foam settings are animation estimates.
- With the paired dispensers installed, the operator presses a preset above the hot or cold tap. A second drink can start alongside it. Hand pours use the transfer glass on the mat. A scoop tips over the lip and the cubes land one by one. Light ice uses five visible cubes. A second hand steadies the blender lid. The matcha bowl and whisk can sit on either bench.
- The barista’s serving tray and the pickup check use the same drink model. The shop’s seal goes on takeaway cups. Ceramic glaze and poured art appear on uncovered sit-in drinks.

## Working a round yourself

![Six Three.js gameplay frames of the owner measuring milk, packing a pastry, adding ice, plating a cookie, steaming a second cappuccino and staging the third smoothie](studies/owner.webp)

Choose **Quick prep** and then **Watch bar** to work from the owner’s side of the counter. The camera follows the actual workstation and the stocked pastry tray. When a payment holds up the next drink, the view moves to the register to follow the active checkout. Selecting an order still pins its receipt on screen. A paused ticket keeps its Resume button. The speech bubble still opens the conversation.

In the bottom left view the first cappuccino is sealed. The second shot is on the worktop while its milk steams. The third shot is on the drip tray. On a smaller machine a waiting cup has to give up its place before the next shot. On the cold bench, a transfer glass holds the measured ingredients until they go into the blender.

The owner’s hands and staged row appear only while watching that order at its current bench. Reloading midway recovers them from the scheduled steps. The hand poses use the same jug volumes, wand position, tongs and ice counts as staff. The controller lets machines run while the owner works on a different cup.

### Starting a shot and pouring milk

![Watch bar in Three.js, showing the espresso key, steam valve, takeaway latte and ceramic latte](studies/owner-pour.webp)

The first frame catches the owner steadying a locked portafilter while pressing the illuminated key. The machine can finish the extraction unattended. In the second frame the owner holds a pitcher under the wand with one hand and turns the valve with the other. The final two frames show separate takeaway and sit-in orders. The milk surface stays level as the pitcher tips. The spout follows the selected pattern as the foam rises.

For multi-drink orders the owner leaves each finished cup on the worktop while preparing the others. Only the last handoff lifts a tray toward the pass. The pass uses its own model for the whole order. A short camera movement connects nearby workstations. Longer moves cut to the destination. Pausing, enabling reduced motion or using software rendering keeps the view fixed at the selected station.

The hand positions draw on [Daniel Case’s steam wand photograph](https://commons.wikimedia.org/wiki/File:Barista_frothing_milk_for_cappuccino_at_Tabak_shop_in_Esino_Lario.jpg). [Christopher Michel’s bar view](https://commons.wikimedia.org/wiki/File:The_Interval_at_Long_Now_%2814936332988%29.jpg) shows the clear work area needed for a pour. [Kim Sammons’s training photograph](https://commons.wikimedia.org/wiki/File:Woman_training_baristas_to_froth_milk.jpg) shows the relative scale of the pitchers and cup.

## What the animation represents

The live room compresses many real seconds of work into a few display frames. Staff move through a shared aisle. A worker too far from a control may arrive after a short step has ended, and an automatic machine can run unattended. Adjacent steps can reuse the same station. Inventory, payment and completion come from the simulation clock. A pose cannot start a machine or consume another portion.

Hand and eye targets use the actual counter coordinates. An arm solver turns the shoulders and wrists over the source animation. Contacts are approximate. These clips cover the main actions, with cuts between steps such as moving a filter from the grinder to the group. The room does not simulate every finger collision, pour or handoff continuously.

## Reproduce the checks

Install the repository dependencies. Set `CHROME` to your Chromium executable if it is elsewhere than `/usr/bin/chromium`.

```sh
node --import tsx --test src/world/{crew,cast,liveTea,liveBar,toolClock,castClock,carryOrder,pickup,serviceView,serviceMove,ownerTools,ownerHand,pourMotion}.test.ts
HOURS=72 node --import tsx tools/people/check-owner.mjs
node --import tsx tools/people/check-contact.mjs
node --import tsx tools/people/check-tools.mjs
```

The owner check runs without WebGL. It samples each active ticket every 50 milliseconds at normal speed. It checks for hands or the matching running machine and counts samples by task, including payments between drinks. Omit `HOURS` to run a shorter six-hour check. The selected cases include the standard menu, advertising, single and triple machines. The owner unit tests separately probe glove contact, cuff alignment, cup spacing and the change from one step to the next.

The last two commands use Chromium with WebGL disabled. They sample all five skinned staff models. They measure the closest hand vertices against simple surfaces around each control, check wrist bend and gaze, and check for movement while paused. These probes are separate from the full renderer.

```sh
FAST=1 SIZE=380 OUT=frames/bench node --import tsx tools/people/work-study.mjs \
  grind:0:1:48:left group:2:1:12:right steam:0:0:54:left pack:1:0:19:high-right

SHADOWS=1 OUT=frames/room node --import tsx tools/people/work-floor.mjs \
  stage:55:bar:jo:latte-hot:1:Oat_milk grind:37 group:17 steam:43:valve \
  pack:21 blend:58 ice:58 finish:86:handoff:jo:latte-iced:1:Light_ice

OWNER=1 WIDTH=918 HEIGHT=555 SHADOWS=1 OUT=frames/pour node --import tsx tools/people/work-floor.mjs \
  group:3 steam:51 finish:84 finish:107:::latte-hot:0

OWNER=1 LEVEL=2 WIDTH=780 HEIGHT=470 SHADOWS=1 OUT=frames/owner node --import tsx tools/people/work-floor.mjs \
  stage:60::2:latte-hot+cortado-hot+cappuccino-hot:0 \
  group:50::1:latte-hot+cortado-hot+cappuccino-hot:0 \
  steam:40::1:latte-hot+cortado-hot+cappuccino-hot:0 \
  whisk:53::1:lemonade-iced+matcha-iced+cold-brew-iced:1 \
  stage:40::2:smoothie-iced+smoothie-iced+smoothie-iced:1
```

In the owner examples the first two fields specify the tool and percentage through the step. A final finish can run into the callout interval. For example, `finish:107` shows the same cup just after its timed bench step ends. Leave the third field empty to use the game camera. The fourth field selects a cup starting from zero. Join product IDs with `+`. The final field selects takeaway with `1` or dine-in with `0`.

The bench tool loads the relevant equipment and one actor. The room tool loads the complete café and supports `LOW=1` for the reduced-power path. Both hold a selected point in a scheduled step to let movements settle. Use a running shift to assess the timing between steps.

To test the actual controls, run `npm run build` followed by `PHONE=1 node --import tsx tools/watch-bar.mjs`. This restores two paused shifts, one with a barista steaming milk and one with three shots pulling together, using the worker and main-thread renderers respectively. It switches cameras, changes the selected ticket, checks the saved orders and clock, and writes screenshots to `frames/watch-bar`.

To check owner preparation on real paused saves, run either of these after the build. The two three-person cases select the second customer and verify that the clock and orders stay unchanged after switching views.

```sh
PHONE=1 MODE=worker SCENE=croissant,milk,round,smoothie node --import tsx tools/watch-bar.mjs
PHONE=1 MODE=local SCENE=cookie,ice,round,smoothie,pay node --import tsx tools/watch-bar.mjs
```

## Visual references

[Hands at work](visual-references.md#hands-at-work) records the original sources, authors and licenses. In particular, look at 03-010 for the valve hand, 03-012 for sight lines, 03-016 for a steady portafilter and 03-055 for different pitcher sizes. [Espresso equipment](visual-references.md#espresso-equipment) includes 04-055 for the machine and cups. [Retail and identity](visual-references.md#retail-and-identity) includes 55-001 for sight lines around the register. The [equipment references](bar.md#construction-references) cover machine dimensions. The photographs informed the layout and poses. The scene, printed checks, labels and tools in these views are built in Three.js.
