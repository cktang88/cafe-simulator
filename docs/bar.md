# Counter equipment

The espresso and tea stations are original three-dimensional models built in TypeScript. No photographs, concept art or AI-rendered images are used as equipment textures. The pressure gauge, control labels, scales and surface grains are drawn procedurally. The [field guide](visual-references.md) records the commercial measurements and photographic references.

## Before opening

Choose **Espresso bar** or **Tea station** from the counter. You can also walk up to the station and press E. Check the hopper or matcha shelf, open the equipment book for maintenance, or try **Test pour**. Choose any drink listed at that station. The slip shows the recipe, stock cost and prep targets before you spend anything.

Starting a test takes ingredients from the oldest available lots and wears the machine. The stockroom holds back ingredients promised for team pickups. Leaving a test early still counts the cup in Finances. A test earns no sales or tips.

An accurate pour dials in one recipe per station until two hours after opening or closing time, whichever comes first. It saves the owner 10% of the drink’s prep time on unmodified quick orders. Sides and employee timing stay the same. A missed test leaves an earlier success in place. Choose **Feature today** on a successful pour to give the drink a board slot at its existing price until closing. Tap the same control to undo it.

Run the two-station scenario with `node --import tsx tools/check-test-pour.mjs`. Set `WEBGL=1` to exercise the live renderer. Set `FRAMES` to an output folder for screenshots.

## Placement

Call `makeBar()` or `makeTea()` from `src/world/bar.ts`. Coordinates are meters with +Y up, +Z facing the operator and the counter top at Y = 0. The caller supplies the counter. The espresso station exports `espressoTrayY` and `espressoSpout` for the left group. Its two outlets sit 25 mm to either side of the center point.

Geometry is dimensioned internally in millimeters and merged by material. Browser instances share immutable geometry and materials. Each station receives independent transforms. Baked vertex occlusion is combined with the scene's HDR environment and shadows. The shader approximates local window reflections, task-light streaks, glass edges and syrup absorption. It does not trace reflections of moving characters.

## Rebuild and verify

After changing geometry, rebake from the repository root with the Embree development libraries available to the native baker.

```sh
node --import tsx tools/bake-bar.ts
node --import tsx tools/check-bar.ts
```

Use `espresso` or `tea` as the last argument to the bake command for a single station. The second command can run without Embree. It checks both files against the mesh layout, verifies finite vertex attributes and counter clearances, and enforces the station budgets of 200,000 triangles and 40 material batches each. Run it before committing updated geometry and its corresponding file under `public/bar/`.

## The group head and tray

In [field photograph 04-066](https://commons.wikimedia.org/wiki/File:Espresso_making_on_Faema_espresso_machine_in_Brno%2C_Brno-City_District.jpg), the cup and steel grate catch much more light than the body of the machine. Four under-hood pools brighten the slats, with an interruption under the saucer. Glossy surfaces use two prefiltered cubemaps made in the actual 3D shop. One records the room in front of the operator. The other records the chamber, including the drain slots, side plates and underside of the group. Each has six faces at four sizes from 64 to 8 pixels. The 208 KiB download is shared by the live shop, design studio and preparation screen.

The shader intersects a reflected ray with the chamber and room bounds. Under the active group, it also intersects a simplified profile of the current vessel, saucer and handle. This approximates a soft reflection in brushed steel without rendering another camera during play. The maps represent the default shop. Machine enamel, the active vessel and night tint change live. Furniture edits, people and individual letters on paper cups do not appear in the reflection.

Coffee accelerates under gravity. Air and syrup streaks travel down each strand according to their time of flight, becoming lighter towards the end of the pull. The camera looks over the high rim of a latte cup and drops a little for espresso in a demitasse.

Rebuild the station maps after changing the chamber. Check the real material, its base lighting and the panel without a cup at the same pose. The checker also accepts `FAST=1` for the software shader.

```sh
node tools/bakeSteel.mjs
node --import tsx --test src/world/{probe,steel,prepFlow}.test.ts
node tools/check-steel.mjs full side latte small paper splash
FILL=.35 FLOW=.76 SEC=1.4 node tools/check-steel.mjs latte small
node tools/check-prep.mjs latte-hot espresso-hot cortado-hot
```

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
