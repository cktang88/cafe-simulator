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

## Daylight on people

The [room bake](../tools/bakeRoom.mts) and [daylight bake](../tools/bakePeople.mts) share the fixed architecture, seven window openings and diffuse reflectances. The second measures the light arriving from six directions at each of 2,622 sample positions. Embree integrates 672 samples per direction with two diffuse reflections. The artist can change chairs, retail, merchandise or lamp placement without leaving a fixed shadow from the previous item.

The 47,196-byte volume fits inside a single three-dimensional texture. The shader interpolates the light surrounding a guest or barista and weights the three contributing sides by the squared surface normal. It replaces part of the broad ambient fill. Sun shadows, skin response and specular reflections remain live. The contribution softens in rain, fades after sunset and tapers away as guests leave. The file describes the original wood and plaster palette. Remodeling does not rebake the volume.

With Embree 4 development files installed, run the native baker and tests from the repository root. The small face check positions all six subjects in the same direct light. The service check saves paired frames without moving any visitor. Omit FAST to use the full Three.js materials.

```sh
bare-three tools/bakePeople.mts frames/daylight.png 32 32 --backend=hq --three=core --fresh=1
node --import tsx --test tools/bakeField.test.ts tools/bakeBounce.test.ts src/world/windowLight.test.ts
FIELD=1 FAST=1 ANGLE=.51 HOUR=16 SUN=1 SHADOWS=1 WIDTH=.33 SIZE=257 node tools/people/face-study.mjs guest1 guest2 guest7 guest3 staff0 staff2
FIELD=1 FAST=1 FACE=2 DESK=read LINE=3 node tools/cast-study.mjs main:4 face:3 laptop:7 in:44 staff:6 tea:6 line:5
```
