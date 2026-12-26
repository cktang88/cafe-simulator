# Software rendering

The café, studio and prep viewport can share the same prefiltered lighting as the opening screen. A browser downloads one compressed cube. If decoding fails, the browser loads the original equirectangular HDR. Headless tools use the HDR.

Install `fast(scene)` after lighting is ready. Its render hooks borrow visible materials during each scene pass and restore the originals immediately afterward. Mesh replacements, color changes, recipe edits and shader hooks survive a redraw. The returned `update()` reads changed lights, fog and environment orientation. Run `dispose()` before releasing the scene.

The shader samples the baked cube directly. For the HDR fallback it integrates diffuse lighting once in spherical harmonics and uses the panorama's mip chain for reflections. It keeps the live sun depth map, vertex lighting, alpha masks, body skinning and facial expressions. It approximates clearcoat and specular response. Cropped room views use six lens samples and three bloom samples. Wide-aperture close-ups keep the full sample count.

## Reproduce the measurements

Run the following from the repository root with Chromium installed.

```sh
node --import tsx --test src/world/fast.test.ts
W=768 H=480 REPEAT=2 node tools/check-fast.mjs floor entry portrait
node tools/compare-fast.mjs floor entry portrait
```

The harness starts fresh SwiftShader browser processes and writes lossless frames, previews and metrics under `frames/fast`. Each frame includes a synchronous pixel readback. The cold measurement includes shadow generation. Repeated frames use the same sun shadow. The CPU field records Chromium GPU-process CPU milliseconds. CPU time may exceed wall time when several rendering threads operate together.

The comparison reports native time divided by software shader time. A value above one indicates a faster software pass. Mean and p95 are absolute channel errors on an 8-bit scale. SSIM compares luminance in 8 × 8 regions. Compare identical camera positions, geometry and lighting. Avoid running other rendering jobs during a timing comparison.

Optional settings include the following.

- `CHROME` selects the Chromium executable and `FRAMES` changes the output directory.
- `MODE=fast` runs only the software pipeline. `PROBE=hdr` forces its fallback probe.
- `PROFILE=1` separates pending canvas work and texture upload from render timing.
- `FLOW=1` replays both optics settings, a cached view and a talking customer in one context.
- `FLOW=surfaces MODE=fast` compares sort order, texture filtering, native shading and a plain geometry pass on one loaded scene.

## Camera movement and shadow updates

A moving software camera can use a reduced index for the two rigid drink stations. It shares the detailed model's normals, UVs, vertex colors and material controls. A static camera switches back to the near model at the workstation. Rebuild the two indices with `node --import tsx tools/station-lod.ts` after changing appliance geometry.

The software room pass rejects out-of-view triangles in JavaScript. Where WebAssembly is available, a conservative depth pass also drops occluded and subpixel triangles. It keeps uncertain edges, near-plane crossings and alpha-tested silhouettes. Glass cannot hide the furniture behind it. Each instance keeps its own index stream, sharing the original vertex attributes. An invalid module, missing response, unexpected viewport or exhausted 64 MiB scratch budget leaves the JavaScript path available.

The renderer briefly puts the camera and the sun on layer 31 when updating shadows. Three still renders all original casters into the sun depth map. The subsequent camera render sees the reduced geometry. Both passes restore the original layers and indices. Animated rigs and hardware rendering bypass this filter.

The checked-in module needs no build tools at runtime. Its source is [raster.c](../tools/graphics/raster.c). Rebuild with Zig 0.14.1 and compare the same WebGL scene with clipping disabled and enabled.

```sh
sh tools/graphics/build.sh
node --import tsx --test src/world/{stationLOD,cpuMask,visibility,walk,venue}.test.ts
MODES=travel,trim,mask REPEAT=3 node tools/movement.mjs
MODES=sun,split,full,scoped REPEAT=2 DENSITY=.87 VIEW=kitchen OUT=frames/oven node tools/movement.mjs
```

The movement harness records submit time and wall time in milliseconds, draw calls, and triangle counts in that order. Each mode ends with the mean GPU-process CPU time for the repeated poses. It excludes the first draw in that mode. `travel` uses the reduced stations, `trim` adds frustum clipping and `mask` adds per-pixel visibility. `sun` and `split` rebuild shadows. `full` and `scoped` keep the existing shadow map. The latter mode in each pair applies the visibility filter.

On Chromium SwiftShader with a 960 × 570 viewport and .87 density, one café view fell from 662,164 to 127,148 triangles with the same shadow map. The two saved PNGs matched byte-for-byte after decoding. Coverage and driver timing vary with camera, view size, device and other running tasks. These are software measurements only.
