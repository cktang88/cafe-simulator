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
