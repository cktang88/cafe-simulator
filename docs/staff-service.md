# From register to pickup

![Eight real-time Three.js views of the café crew preparing a check](studies/staff.webp)

During service, choose **Watch bar** or press **V**. The camera follows the station working on the selected ticket. If that customer is still in line, it shows a drink in progress. Select another ticket to follow its preparation, or pause for a closer look. Choose **Counter**, press **V** again or press **Esc** to face the guests.

The room follows the active step for each member of staff. A pump, tea basket, filter or blender can run while the operator starts another cup. A free cashier can box a croissant during extraction. Working alone, the barista reserves it before moving to the drinks. Taking payment takes priority over helping at the display. A free all-rounder already at the rear bench can help on a cold-drink ticket. The lead still owns the check, and the helper is available for the next assignment. See the [equipment guide](bar.md) for the machine capacities and timings.

## What to watch

- The cashier reads the tilted register and taps two rows. At the pastry case, spring tongs reach the tray stocked with the ordered bake. The food clears the shelf before it comes down to the plate or paper carton.
- A chilled drink starts with an empty rolled-rim glass and the guest’s printed check. A steamed drink starts with the measured portion from the cooler’s whole or oat milk bottle. A cortado uses a smaller pitcher.
- The grinder holds the basket on its fork. At the group, one hand steadies the walnut handle while the other taps the key. Each active group has its own shot and receiving cup.
- At the wand, the operator steadies the steel jug by its handle, touches the steam valve and watches the surface. The pitcher rises for a smaller measure. Cappuccino foam takes more space than a flat white’s. The foam settings are animation estimates.
- With the paired dispensers installed, the operator presses a preset above the hot or cold tap. A second drink can start alongside it. Hand pours use the transfer glass on the mat. A scoop tips over the lip and the cubes land one by one. Light ice uses five visible cubes. A second hand steadies the blender lid. The matcha bowl and whisk can sit on either bench.
- The barista’s serving tray and the pickup check use the same drink model. The shop’s seal goes on takeaway cups. Ceramic glaze and poured art appear on uncovered sit-in drinks.

## What the animation represents

The live room compresses many real seconds of work into a few display frames. Staff move through a shared aisle. A worker too far from a control may arrive after a short step has ended, and an automatic machine can run unattended. Adjacent steps can reuse the same station. Inventory, payment and completion come from the simulation clock. A pose cannot start a machine or consume another portion.

Hand and eye targets use the actual counter coordinates. An arm solver turns the shoulders and wrists over the source animation. Contacts are approximate. These clips cover the main actions, with cuts between steps such as moving a filter from the grinder to the group. The room does not simulate every finger collision, pour or handoff continuously.

## Reproduce the checks

Install the repository dependencies. Set `CHROME` to your Chromium executable if it is elsewhere than `/usr/bin/chromium`.

```sh
node --import tsx --test src/world/{crew,cast,liveTea,liveBar,toolClock,castClock,carryOrder,pickup}.test.ts
node --import tsx tools/people/check-contact.mjs
node --import tsx tools/people/check-tools.mjs
```

The last two commands use Chromium with WebGL disabled. They sample all five skinned staff models. They measure the closest hand vertices against simple surfaces around each control, check wrist bend and gaze, and check for movement while paused. These probes are separate from the full renderer.

```sh
FAST=1 SIZE=380 OUT=frames/bench node --import tsx tools/people/work-study.mjs \
  grind:0:1:48:left group:2:1:12:right steam:0:0:54:left pack:1:0:19:high-right

SHADOWS=1 OUT=frames/room node --import tsx tools/people/work-floor.mjs \
  stage:55:bar:jo:latte-hot:1:Oat_milk grind:37 group:17 steam:43:valve \
  pack:21 blend:58 ice:58 finish:86:handoff:jo:latte-iced:1:Light_ice
```

The bench tool loads the relevant equipment and one actor. The room tool loads the complete café and supports `LOW=1` for the reduced-power path. Both hold a selected point in a scheduled step to let movements settle. Use a running shift to assess the timing between steps.

To test the actual controls, run `npm run build` followed by `PHONE=1 node --import tsx tools/watch-bar.mjs`. This restores two paused shifts, one with a barista steaming milk and one with three shots pulling together, using the worker and main-thread renderers respectively. It switches cameras, changes the selected ticket, checks the saved orders and clock, and writes screenshots to `frames/watch-bar`.

## Visual references

[Hands at work](visual-references.md#hands-at-work) records the original sources, authors and licenses. In particular, look at 03-010 for the valve hand, 03-012 for sight lines, 03-016 for a steady portafilter and 03-055 for different pitcher sizes. [Espresso equipment](visual-references.md#espresso-equipment) includes 04-055 for the machine and cups. [Retail and identity](visual-references.md#retail-and-identity) includes 55-001 for sight lines around the register. The [equipment references](bar.md#construction-references) cover machine dimensions. The photographs informed the layout and poses. The scene, printed checks, labels and tools in these views are built in Three.js.
