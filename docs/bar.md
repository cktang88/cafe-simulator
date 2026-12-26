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
