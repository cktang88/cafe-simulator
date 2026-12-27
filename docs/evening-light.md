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
## Sun on the floor and at the counter

Low morning light enters through the door and high front arches. Near noon the long windows catch the sun. The fixed part of the room is traced at nine headings from 05:30 through 20:00. [The baker](../tools/bakeSolar.mts) sends 512 cosine-weighted rays from each of six sides of 3,933 sample points at each heading. That gives 108,739,584 initial samples with up to two diffuse reflections. The direct sun still uses the live shadow map. Window light, the room bake and sunlight now use [measured texture colors](../tools/bakeReflectance.ts). Averaging after sRGB decoding preserves the warm reflection from a wood floor even when the material was tinted to compensate for its scan.

The 637,146-byte file contains nine sets of RGB values. When the sun moves, the game interpolates two adjacent times into one 94,392-byte 3D texture. A guest moving through the room samples it with the surface normal. For the cached room, depth supplies a plane normal and the surface’s color estimates its diffuse response. Clouds and the seasonal clock change the strength and color of the light. When the field is unavailable, the room keeps the broad fill light.

This is precomputed diffuse light from the original architecture and palette. The geometry and albedo of a new armchair or wall finish do not change the stored bounce, and the nine reference headings use the first day’s sun elevation. The visible furniture, sun position, materials, moving silhouettes and direct shadows still change. Glass and polished metal need their own reflection treatment.

With [bare-three](https://github.com/cktang88/bare-three) on the path and Embree 4 installed, run the following in order. The small image on each bake command initializes the headless renderer. The data used by the game go to `public/mat`. Allow a few minutes for all the sun positions.

```sh
export BARE_THREE_TIMEOUT=1200000 BARE_THREE_MAXTIME=1260
bare-three tools/bakeRoom.mts frames/room.png 32 32 --backend=hq --three=core --fresh=1
bare-three tools/bakePeople.mts frames/daylight.png 32 32 --backend=hq --three=core --fresh=1
bare-three tools/bakeSolar.mts frames/solar.png 32 32 --backend=hq --three=core --fresh=1
node --import tsx --test tools/bakeReflectance.test.ts src/world/daylight.test.ts src/world/sunBounce.test.ts
SOLAR=1 FAST=1 FACE=2 DESK=read LINE=3 node tools/cast-study.mjs main:4 face:3 line:5 staff:6 in:44
SHOTS='[{"name":"morning"},{"name":"sky","sunBounce":0,"reuse":true},{"name":"afternoon","hour":16}]' FAST=1 node tools/light-study.mjs
```
## Light between the counter and the windows

The high-quality WebGL view tests whether the window bars, leaves and furniture block sunlight along each camera ray. The pass divides that distance into four portions. A small texture holds how much of each portion is in the sun. The full-size image supplies the exact depth where the integration stops, so light behind the till card stays behind it. This approximates [single scattering](https://pbr-book.org/4ed/Volume_Scattering/Volume_Scattering_Processes) with a [Henyey–Greenstein phase function](https://pbr-book.org/4ed/Volume_Scattering/Phase_Functions). The directional coefficient of 0.39 and the amount of suspended material are visual choices. The game does not simulate individual dust particles.

Each side of the texture is a quarter of the viewport. A 1,280 × 768 frame uses 240 KiB for this pass. The software path tests 40 points per small pixel, the hardware path 64. The result stays in the cached room while guests move. Their shadows and contact shading still update, though moving guests do not interrupt the stored shafts of light. The effect skips the back rooms, low graphics setting, software walking overlay and night.

The [small browser test](../tools/check-sun-air.mjs) moves an occluder across two dark surfaces and resizes the viewport. At the original size the shadow and opening averaged 17 and 93 in the red channel, respectively. With the wall reversed they measured 93 and 17. The card in front measured 22 and stayed legible. At night the two surfaces matched.

```sh
node tools/check-sun-air.mjs
SHOTS='[{"name":"clear","air":0},{"name":"opening","air":1,"reuse":true},{"name":"window","angle":"window","hour":8}]' node tools/light-study.mjs
```
