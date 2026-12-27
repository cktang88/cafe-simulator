# Software rendering

The café, studio and prep viewport can share the same prefiltered lighting as the opening screen. A browser downloads one compressed cube. If decoding fails, the browser loads the original equirectangular HDR. Headless tools use the HDR.

The packed cube stores red and blue relative to green, then stores byte differences for each color plane and the shared exponent. The loader accepts both the original RGBE bytes and the new RGD1 header. This reduces the cold response body from 1,483,125 bytes to 863,229 bytes while preserving each texel and roughness level. A local static-server check measured savings of 619,403 bytes with HTTP gzip and 619,899 with Brotli quality 5. Regenerate the asset on Node 24 with `node tools/probe.mjs`. Use `node tools/probe.mjs --check` to compare the lighting on matte, metallic and glazed sample spheres against the original HDR.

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

## Loading a saved shop

Measure the production app in a fresh Chromium process. The first navigation is cold. The second uses the same browser cache.

```sh
PROFILE=1 STILLS=1 LOSSLESS=1 REPEAT=2 W=960 H=570 node --import tsx tools/first-frame.mjs
node --import tsx --test src/world/{join,rounded,stationLOD,readiness,roomFinish,cpuMask}.test.ts
```

The default output is `frames/start`. Compare the PNGs with the same save and viewport. Use `OPEN=1` for active service or `LOCAL=1` for the main-thread renderer. After the first build, `SKIP_BUILD=1` reuses its code and timing marks. Build again when changing source files or adding profiling.

Each row of `timing.json` uses milliseconds from page navigation. Worker marks are translated to that same clock. `selected` covers loading the actual room and its lighting. `drawn` means the draw commands were submitted. `complete` includes the presentation wait. With `PROFILE=1`, `gpuCpuMs` reports Chromium GPU-process CPU time, which may exceed elapsed time under SwiftShader. `room` captures the static color pass before the optics reset Three’s counters. The triangle and draw counts cover that pass alone. Program and texture counts include resources already allocated for shadows. On a software renderer, `shadows` separately captures triangle and draw totals from the light camera.

In a 960 × 570 morning comparison, starting the visibility pass alongside material loading and skipping fully hidden meshes reduced the first color pass from 225,919 to 124,795 triangles and from 226 to 187 draws. Sharing the room finish shader brought the program count from 33 to 27 across these changes. The resulting frame matched a full geometry reference pixel for pixel. Keep a full reference for comparisons across camera angles, since edge coverage can change with the viewport. Startup times on a shared software renderer vary considerably.

The procedural builders retain the vertex order used for baked bounce light, distant mesh indices and moving bar tools. Tests check rounded profiles against Three’s reference geometry and verify that packing directly into the destination keeps seams, normals, transforms and per-piece paint intact.

## Camera movement and shadow updates

A moving software camera can use a reduced index for the two rigid drink stations. It shares the detailed model's normals, UVs, vertex colors and material controls. A static camera switches back to the near model at the workstation. The LOD2 payload stores the difference between successive vertex numbers and separates low and high bytes before compression. The opening espresso bar and tea station transfer 82,593 bytes combined, down from 245,881, with the same vertex sequences. Existing LOD1 caches still load. Rebuild all equipment levels with `node --import tsx tools/station-lod.ts` after changing appliance geometry.

The software room pass rejects out-of-view triangles in JavaScript. Where WebAssembly is available, a conservative depth pass also drops occluded and subpixel triangles. It keeps uncertain edges, near-plane crossings and alpha-tested silhouettes. Glass cannot hide the furniture behind it. Each instance keeps its own index stream, sharing the original vertex attributes. An invalid module, missing response, unexpected viewport or exhausted 64 MiB scratch budget leaves the JavaScript path available.

The renderer briefly puts the camera and the sun on layer 31 when updating shadows. For a single directional light with a PCF shadow map, the filter independently tests triangle coverage against the light camera and its own texel grid. A caster behind the player can still shade the room. Three handles depth and alpha testing. An orthographic camera needs no extra CPU depth buffer for this coverage test. Both passes restore the original layers and indices. Animated rigs, custom depth materials, multiple lights casting shadows, unsupported map sizes and hardware rendering use the existing shadow path.

In the same 960 × 570 morning scene the 2048 × 2048 shadow pass fell from 679,785 triangles in 261 draws to 268,648 in 238 draws. In eight alternating trials on the same loaded SwiftShader scene, median shadow submission through synchronous readback fell from 627 to 417 ms. The two active-service frames matched pixel for pixel. The planning frame also matched the original full geometry reference. Compare against an unfiltered render with the same saved game, lighting and viewport. These measurements apply to this pass on the shared CPU host.

The checked-in module needs no build tools at runtime. Its source is [raster.c](../tools/graphics/raster.c). Rebuild with Zig 0.14.1 and compare the same WebGL scene with clipping disabled and enabled.

```sh
sh tools/graphics/build.sh
node --import tsx --test src/world/{stationLOD,cpuMask,visibility,walk,venue}.test.ts
MODES=travel,trim,mask REPEAT=3 node tools/movement.mjs
MODES=sun,split,full,scoped REPEAT=2 DENSITY=.87 VIEW=kitchen OUT=frames/oven node tools/movement.mjs
```

The movement harness records submit time and wall time in milliseconds, draw calls, and triangle counts in that order. Each mode ends with the mean GPU-process CPU time for the repeated poses. It excludes the first draw in that mode. `travel` uses the reduced stations, `trim` adds frustum clipping and `mask` adds per-pixel visibility. `sun` and `split` rebuild shadows. `full` and `scoped` keep the existing shadow map. The latter mode in each pair applies the visibility filter.

On Chromium SwiftShader with a 960 × 570 viewport and .87 density, one café view fell from 662,164 to 127,148 triangles with the same shadow map. The two saved PNGs matched byte-for-byte after decoding. Coverage and driver timing vary with camera, view size, device and other running tasks. These are software measurements only.

## Walking when WebGL runs on the CPU

Hardware WebGL stays in Three.js throughout. On software GL, walking can hand the short moving view to a dedicated WebAssembly worker. The camera, scene geometry, textures, skinning matrices, guest routes, clock and interaction targets still come from the live Three.js room. The optional worker uses a smaller framebuffer, perspective-correct interpolation, mipmaps, a sun depth map, the same prefiltered environment and simplified material lighting. Motion skips some effects such as facial morphs, contact occlusion and rain on glass. At rest the full WebGL view takes over after the GPU fence signals completion.

Only one room can use this worker. It is disabled on browsers reporting less than 4 GB of device memory. Each scene upload is split into chunks. One frame may be in flight at a time, so a busy renderer cannot queue up stale camera poses. The worker adjusts its budget from 82,500 to 205,000 pixels according to recent frame times. It restarts above 190 MiB of allocated scene data and rejects allocations above 216 MiB. These figures describe the worker allocator alone. A room switch, failed download, unsupported SIMD, upload timeout or graphics recovery leaves the normal Three.js path available.

The checked-in [module](../public/engine/foot.wasm) can be rebuilt from [travel.c](../tools/quick/travel.c) with Zig 0.14.1. The paired study uses the same game camera and a loaded room with five animated people. The walking tour checks inputs, camera handoff, paused changes, room switches, guest dialogue and table service.

```sh
sh tools/quick/build.sh
node --import tsx --test src/world/{walkBuffers,walkingRenderer,walkingVisit}.test.ts
BENCH=9 CAST=2 WEBGL=1 ANGLE='[null,[-0.18,1.58,0,-0.06,1.56,-1.16],[3.47,1.615,-3.57,-0.58,1.53,0.72]]' node tools/quick/check.mjs
WEBGL=1 WORKER=1 PORTRAIT=1 W=855 H=550 node --import tsx tools/tour.mjs
```

At an 835 × 498 viewport on the four-core development host, the second and third poses in the paired study had rolling worker render times of 108 and 101 ms. Synchronous SwiftShader redraws with readback took 1,425 and 1,968 ms. The worker took 3.86 seconds to warm up in the background and used 139,385,040 bytes after the first cast upload. The timings exclude browser presentation and measure different amounts of postprocessing. These numbers describe a software renderer under a specific load. Measure on the target hardware before setting a frame-rate expectation.

## Room edges

The static HDR frame now resolves high-contrast edges before lens blur, occlusion and glare. Four bilinear samples estimate the edge tangent. Two short samples follow it, with weaker correction where they cross a different edge. The hardware path retains its multisample target and uses 54% of the correction. The cache keeps these reads out of subsequent guest-only frames.

Reproduce the matched till crops and time individual passes on the same already-loaded shop.

```sh
W=728 H=416 FAST=1 LOSSLESS=1 OUT=frames/large SHOTS='[{"name":"till","scale":3,"edge":0}]' node tools/light-study.mjs
W=728 H=416 FAST=1 LOSSLESS=1 OUT=frames/optics SHOTS='[{"name":"till-src","edge":0},{"name":"till-aa","edge":1,"reuse":true}]' node tools/light-study.mjs
node tools/compare-edges.mjs frames/optics frames/large
PROFILE=1 FLOW=1 REPEAT=1 MODE=fast W=728 H=416 node tools/check-fast.mjs floor
```

The comparison prints RMS error, mean absolute error and relative gradient magnitude for the whole frame and for high-contrast edges. The reference is a 3× render integrated in approximately linear light. Both small images use the same HDR buffer. In the seven-view morning study, edge RMS error fell from 25.41 to 22.17 at the till, 28.58 to 22.96 on the floor, 21.49 to 18.72 at the sidewalk menu and 23.60 to 20.28 in rain. The three other views improved by 9–14%. Edge contrast retained 94–98% of the reference. Keep planting, weather and time identical between runs.

On the shared CPU machine the two filtered optical passes took 530 and 655 ms on average, versus 628 and 789 ms unfiltered. This variance is too large to infer a speed change. These measurements include readback and the final tone curve. The cached draw used 357 ms of GPU-process CPU time compared with 8,010 ms for a full redraw. Measure on the target device before setting a frame-rate budget.

### Moving edges

The room is already filtered before it enters the cache. On single-sample software WebGL, use the live depth comparison and the closest contact-shadow tap to pick out silhouettes and steep changes in depth. Apply the same directional filter at those pixels in the existing display shader. Multisampled targets keep their own resolve.

To repeat the backlit turn, render a short speaking pose with a pale background and the actual room daylight grid. The last render supersamples the same pose with filtering off.

```sh
export ANGLE=-.45 TALK=1 TURN=6 FAST=1 SHADOWS=1 SUN=.41 FIELD=1 WIDTH=.32 BACKDROP='#f2eedc'
OUT=frames/raw SIZE=256 EDGE=0 node tools/people/face-study.mjs guest5 guest11 staff1 guest9
OUT=frames/trial SIZE=256 node tools/people/face-study.mjs guest5 guest11 staff1 guest9
OUT=frames/large SIZE=512 EDGE=0 node tools/people/face-study.mjs guest5 guest11 staff1 guest9
node tools/compare-edges.mjs frames/trial frames/large frames/raw
```

On Chromium SwiftShader the filtered edge RMS was lower on all 24 frames. The mean per-frame reduction was 15.7%. Edge gradient strength relative to the downsampled reference decreased by 2.4 percentage points. This small loss of sharpness is easiest to see at hair against a bright window. The measurement compares individual frames to an antialiased target. It does not measure motion smoothness or frame rate.
