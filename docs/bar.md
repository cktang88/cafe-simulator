# Counter equipment

The espresso and tea stations are original three-dimensional models built in TypeScript. No photographs, concept art or AI-rendered images are used as equipment textures. The pressure gauge, control labels, scales and surface grains are drawn procedurally. The [field guide](visual-references.md) records the commercial measurements and photographic references.

## Before opening

Choose **Espresso bar** or **Tea station** from the counter. You can also walk up to the station and press E. Check the hopper or matcha shelf, open the equipment book for maintenance, or try **Test pour**. Choose any drink listed at that station. The slip shows the recipe, stock cost and prep targets before you spend anything.

Starting a test takes ingredients from the oldest available lots and wears the machine. The stockroom holds back ingredients promised for team pickups. Leaving a test early still counts the cup in Finances. A test earns no sales or tips.

An accurate pour dials in one recipe per station until two hours after opening or closing time, whichever comes first. It saves the owner 10% of the drink’s prep time on unmodified quick orders. Sides and employee timing stay the same. A missed test leaves an earlier success in place. Choose **Feature today** on a successful pour to give the drink a board slot at its existing price until closing. Tap the same control to undo it.

Run the two-station scenario with `node --import tsx tools/check-test-pour.mjs`. Set `WEBGL=1` to exercise the live renderer. Set `FRAMES` to an output folder for screenshots.

## Equipment and service

In **Office → Gear**, tap an upgrade thumbnail to compare the installed station with the next model. Previewing is free. Installing is available before opening and restores condition. The illustrations are renders of the default café with each equipment set installed.

| Level | Espresso bar | Drinks bench | Bakery oven |
| --- | --- | --- | --- |
| 1 | 508 mm, one group and one steam wand | Hand tools, three infusers and one mixing spot | Two sheets per chamber, four total |
| 2 | 724 mm, two groups and two wands | Chilled rail, four infusers and two mixing spots | Convection fans and six sheets |
| 3 | 940 mm, three groups and two wands | Metered water, five infusers and three mixing spots | Extra runners and eight sheets |

One portafilter splits its 18 g double through two spouts into one cup. A second ticket can grind while the first extracts. Independent work such as the tea basket and filter cone can keep running while a staff member works on a different cup. The barista, vessels and drink colors follow the active line item. The full manual station has its own close-up tools and hand poses.

The two gauge faces show typical brew and boiler pressures on separate scales. Their needles are fixed. The illuminated button above each group follows its extraction. Tea darkens as it steeps, and the water climbs about 1.5 mm at the glass edge. Condensation appears on cold tumblers below the fill line. In the filter cone the paper takes up coffee as the grounds bloom. The last water drains into the marked glass server after the automated pour stops.

The coffee bar accumulates fines, splash marks and water deposits. The kettle skirt and ice rail collect scale. The oven darkens with use. Below 50% condition the pilot lights turn amber and Gear shows the extra time from wear. At 35% or less the warning turns red. Auto-service, when enabled and affordable, pays the fee overnight. Manual service clears the warning and removes residue without rebuilding the room.

### Timing the rush

Each espresso station combines the listed machine with a grinder. Its 18 g dose, distribution, tamp and lock take about 12.6, 10.7 or 8.8 seconds with successive upgrades. The [Mahlkönig E80S](https://www.mahlkoenig.com/en-de/products/e80s-grinder) and [E80W](https://www.mahlkoenig.com/en-de/products/e80w-grind-by-sync) list grinding speeds of 6–7 g/s at 50 Hz or 7–8 g/s at 60 Hz under their test conditions. The handling times are game estimates. The pump still runs 28 seconds at every tier. At the top tier this leaves over ten seconds of simultaneous extraction for a batch of three espressos. A finished basket needs 8.4 seconds for a purge before its group can take a new shot. With a line of drinks, the game checks the head and the barista’s hands before booking a grind. It leaves a fresh dose waiting at most the length of the purge. You can keep taking orders or work another station during extraction.

For a party, the bar groups the setup tasks and starts long brews early. A lone barista can collect the pastries before crossing to the espresso machine. The [rush-hour review](service-audit.md) measures the wait from the first completed cup until the order is called.

### Construction references

- [La Marzocco Linea Classic S](https://lamarzoccousa.com/commercial-products/espresso-machines/linea-classic-s/) shows the relationship between frame width, number of groups, steam fittings and the high cup rail. The game draws its own fixtures and controls. Single and triple widths approximate 20 and 37 inches. The two-group machine retains the original 724 mm frame.
- [Marco POUR'D](https://marcobeveragesystems.com/us/products/pourd-con-3b/) informed the overhanging outlet and three dose buttons. The game's separate hot and cold fonts sit on the same rail with a grated drain under each outlet.
- [Choice ninth-size steam table pan](https://www.webstaurantstore.com/choice-1-9-size-standard-weight-anti-jam-stainless-steel-steam-table-hotel-pan-4-deep/4070949.html) shows the rolled edge, rounded corners and inset walls used in the two garnish wells.
- [Hario ceramic dripper](https://global.hario.com/product/coffee/dripper/VDC.html), [Poursteady](https://poursteady.com/) and [Hiroia](https://www.hiroia.com/) show the filter cone, grip at the server neck, water clearance and one- and multi-cup installations. The automatic brewer has a custom cantilevered head. In manual prep, bloom for 35 seconds and finish a 255 ml pour in circles with the gooseneck kettle.
- [Field photos](visual-references.md#espresso-equipment) 04-055, 04-000, 04-168 and 26-008 show cup stacks, hardware, control spacing and grinder residue.

## Placement

Call `makeBar(g.equipment.espresso.level)` or `makeTea(g.equipment.prep.level)` from `src/world/bar.ts`. The simulation stores levels 0 through 2. Coordinates are meters with +Y up, +Z facing the operator and the counter top at Y = 0. The caller supplies the counter. Get the horizontal group position from `coffeeAnchors(level,lane).group`. The two outlets sit 25 mm to either side of this center, at the height and depth given by `espressoSpout`. The grate is at `espressoTrayY`.

Geometry is dimensioned internally in millimeters and merged by material. Browser instances share immutable geometry and materials. Each station receives independent transforms. Baked vertex occlusion is combined with the scene's HDR environment and shadows. The shader approximates local window reflections, task-light streaks, glass edges and syrup absorption. It does not trace reflections of moving characters.

## Rebuild and verify

After changing geometry, rebake from the repository root with the Embree development libraries available to the native baker.

```sh
node --import tsx tools/bake-bar.ts
node --import tsx tools/station-lod.ts
node --import tsx tools/check-bar.ts
```

Use `espresso` or `tea` as the last argument to the bake command for a single station. The last command can run without Embree. It checks all six stations against the mesh layout, verifies finite vertex attributes and counter clearances, and enforces the station budgets of 200,000 triangles and 40 material batches each. Run it before committing updated geometry and its corresponding file under `public/bar/`.

## The group head and tray

In [field photograph 04-066](https://commons.wikimedia.org/wiki/File:Espresso_making_on_Faema_espresso_machine_in_Brno%2C_Brno-City_District.jpg), the cup and steel grate catch much more light than the body of the machine. Two or four under-hood pools brighten the slats, with an interruption under the saucer. Glossy surfaces use two prefiltered cubemaps made in the actual 3D shop. One records the room in front of the operator. The other records the chamber, including the drain slots, side plates and underside of the group. Each has six faces at four sizes from 64 to 8 pixels. The 209–211 KiB download for the installed machine is shared by the live shop, design studio and preparation screen.

In manual prep, the shader intersects a reflected ray with the chamber and room bounds. Under the active group, it also intersects a simplified profile of the current vessel, saucer and handle. This approximates a soft reflection in brushed steel without rendering another camera during play. During live service a thin layer on the rear panel reflects all active cups and streams together. The panel and the contact shadows beneath the cups update over the saved room image. Switching tickets leaves the rest of the counter intact. The maps represent the default shop. Machine enamel, the active vessel and night tint change live. Furniture edits, people and individual letters on paper cups do not appear in the reflection.

Coffee accelerates under gravity. Air and syrup streaks travel down each strand according to their time of flight, becoming lighter towards the end of the pull. The camera looks over the high rim of a latte cup and drops a little for espresso in a demitasse.

Rebuild the station maps after changing the chamber. Check the real material, its base lighting and the panel without a cup at the same pose. The checker also accepts `FAST=1` for the software shader.

```sh
for level in 0 1 2
do
  LEVEL=$level node tools/bakeSteel.mjs
done
node --import tsx --test src/world/{probe,steel,prepFlow,barWear,liveBar,liveTea,crew,backTrays}.test.ts
node tools/check-steel.mjs full side latte small paper splash
FILL=.35 FLOW=.76 SEC=1.4 node tools/check-steel.mjs latte small
node tools/check-prep.mjs latte-hot espresso-hot cortado-hot
```

### Live and still renders

Use `LEVEL=2` for three groups and `CONDITION=25` for overdue maintenance. The `pulls` study uses a real ticket batch, with branded takeaway cups and a porcelain cup. The drinks study includes the metered hot and cold taps, steeping, whisking, spinning blender and filter bed.

Use the second command below to see the bar in the furnished café, with the same lens as the in-game espresso station. It compares the saved empty view with the cleared machine after service. The remaining angles inspect the chambers and gauges up close. The isolated steel study uses a dark surround for inspecting silhouettes.

```sh
LEVEL=2 CONDITION=25 node tools/check-steel.mjs dose pulls milk
LEVEL=2 CONDITION=25 node tools/check-live-tea.mjs idle bar clear side close drops finish dials
FAST=1 node tools/check-live-tea.mjs bar ice steep filter
node tools/check-live-tea.mjs
SHOP=1 node tools/check-prep.mjs filter-hot
SHOP=worker node tools/check-prep.mjs filter-hot
NATIVE=1 STILLS=1 node tools/check.mjs bar bar-2 bar-3 tea tea-2 tea-3
node tools/station-cards.mjs
node --import tsx tools/check-gear.mjs
```

The two asset generation commands update the room loading images and the installed and service-due illustrations in Gear. Use `FRAMES=frames/gear` with the last command to save each purchase state at desktop and phone widths.

## Milk art and iced drinks

Choose **Milk art** in a hot latte, flat white, cortado, mocha or matcha recipe. The heart, tulip, rosetta or plain finish is part of the saved recipe and follows the drink to the menu, manual station and guest table. Icing the drink or covering it in cream or a thick foam cap hides the choice. A light drizzle still shows the design underneath.

During a manual pour the spout drops to float the milk. A heart spreads in place, a tulip builds in pulses and a rosetta uses a side-to-side movement. Tap **Draw through** or press Space in the green band to lift the jug and pull through the design. Quick prep and staff use the same finished recipe. Changing the pattern costs no extra ingredients or timed actions.

- The jug uses its actual inside profile to intersect a level milk surface as the spout tips. A shader reveals the strokes in the order the wrist lays them down. The motion and mixing are approximations, with no fluid solver.
- The glass uses relative recipe volumes normalized to its serving line. Chai, milk, tonic and matcha use distinct colors and mixing stages. Ice displacement follows the glass taper. A 45 g light scoop has three pieces and leaves more headroom than the six-piece 94 g scoop. The same instanced cubes drop into the drink before a takeaway lid seats.
- Opaque cups and saucers receive shadows in the cached counter pass. Clear vessels stay in the live pass with the moving liquid. The pitcher and kettle cast soft projected shadows that spread as the tool rises.

Technique references include [Blue Bottle's milk steaming guide](https://bluebottlecoffee.com/us/eng/brew-guides/milk-and-art), [Ippodo's matcha latte](https://ippodotea.com/blogs/recipes-to-brew-japanese-tea/matcha-latte-recipe) and the public [Barista Hustle latte art course outline](https://www.baristahustle.com/education-products/single-course-sales/course-latte-art/#courseOverview). The [photo index](visual-references.md#matcha-and-cold-drinks) records the leaf and heart patterns (74-037 and 74-039), hot and iced glassware (76-056) and [cappuccino foam](visual-references.md#hands-at-work) (03-023). The in-game materials and strokes are procedural.

### Inspect a pour

With the development server on port 5173, the study tool loads the real station renderer in isolation. Each argument is a product ID with optional milk art, step index and order type separated by colons. A negative index counts back from the last step. Set `NATIVE=1` to exercise full materials on software WebGL. This checks shader compatibility without measuring physical GPU performance.

```sh
node tools/pour-study.mjs latte-hot:heart matcha-hot:rosetta matcha-iced::-2 latte-iced::-1:light
W=390 H=844 node tools/check-prep.mjs latte-hot matcha-iced
node --import tsx tools/check-prep-loop.mjs
```

Regenerate the small transparent thumbnails for the alternate pours with `node tools/catalog.mjs --pours`. The catalog uses the same Three.js cup models as service.
