# Counter equipment

The espresso and tea stations are original three-dimensional models built in TypeScript. No photographs, concept art or AI-rendered images are used as equipment textures. The pressure gauge, control labels, scales and surface grains are drawn procedurally. The [field guide](visual-references.md) records the commercial measurements and photographic references.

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
