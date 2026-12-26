# Lighting a late shift

The [interior study](interior-study.md) shows the repeating globes over Elegy’s window table, the dark shades at Tatte and the tall divided arches at La Farm. London Bagel Museum uses smaller warm lights against dark beams and walls. For another view of warm pendant light on a table facing a cool street, see [Snow outside](https://commons.wikimedia.org/wiki/File:Snow_The_Works_Caf%C3%A9_118_Main_Street_downtown_Brattleboro_VT_April_2026_01.jpg) by Artaxerxes, listed as 39-035 in the [photo index](visual-references.md).

## What changes after sunset

Six pendants hang above the tables and three hang over service. The model, pane reflections and [counter highlights](register.md) use the same fixture positions. The shade changes the bright area seen in a window. For a metal cone the visible source is the small bulb below the reflector. A globe emits across its shell, with a brighter center and a shadow below its collar. The reflected ray follows the pane when someone swings the front door open.

For each new camera view, the room pass uses depth to estimate which surfaces face the light. A globe lights the ceiling above it. A metal cone concentrates light downward. The shelf strips and two menu lamps share an independent task light control. The indirect lighting bake still represents the original room. These local effects approximate spill and reflections. The glass does not mirror moving guests, and pendant lights do not have individual shadow maps.

The globes hang between two rows of tables. The inner table center is 1.123 m across from its lamp, the outer one 0.97 m. A diffuse globe reaches both. The moving cast and the room share one falloff function. It blends two directions while preserving mean squared distance, so a guest crossing between two lights never gets an extra highlight at the midpoint. A height curve approximates the furniture screening the floor. It does not trace individual chair shadows.

At the counter, the menu lamps overlap at the lower price rows. The response of dark ink is restrained to keep both pale lettering on chalk and dark print on paper legible. The brass pastry case has two diffusers inside its front rails. They share the task light control with the menu and the shelving. Compare the contrast between trays and background in London Bagel Museum (`lbm-10`, `lbm-39`), La Farm (`farm12-00`) and Tatte (`tatte-11`) in the [interior photo index](interior-sources.json).

During service, the room can stay cached. On overcast days and after sunset, the cast pass fits a plane to nearby depth samples on the same cheek or sleeve. A depth threshold rejects taps that cross a silhouette. This also lets a barista catch the light reflected up from each worktop. The calculation reuses the existing texture samples and draw calls. Ordinary sunlight has its own shadow pass.

## Reproducing the checks

Run these small Chromium scenes from the repository root. They verify lamp reflections through moving glass, the brightness profile of all six shades, illumination at the menu, shelving, both pastry tiers and two table positions, and the color reaching a moving figure. The cast check verifies that movement leaves the room cached. The final command repeats the table and service probes in the walking renderer.

```sh
node tools/check-pane.mjs
OUT=frames/opal node tools/check-lighting.mjs
FAST=1 OUT=frames/opal-fast node tools/check-lighting.mjs
node tools/actor-light.mjs
node --import tsx --test src/world/walkingRenderer.test.ts
```

Compare the same room at different times with the scene loaded once.

```sh
OUT=frames/late-shift node tools/light-study.mjs 7:Sunny:entrance 20:Sunny:entrance 20:Sunny:pendant 20:Sunny:window 20:Sunny:tea
```

Chromium with SwiftShader can exercise both material shaders. It cannot predict frame time on a discrete GPU.
