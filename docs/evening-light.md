# Lighting a late shift

The [interior study](interior-study.md) shows the repeating globes over Elegy’s window table, the dark shades at Tatte and the tall divided arches at La Farm. London Bagel Museum uses smaller warm lights against dark beams and walls. For another view of warm pendant light on a table facing a cool street, see [Snow outside](https://commons.wikimedia.org/wiki/File:Snow_The_Works_Caf%C3%A9_118_Main_Street_downtown_Brattleboro_VT_April_2026_01.jpg) by Artaxerxes, listed as 39-035 in the [photo index](visual-references.md).

## What changes after sunset

Six pendants hang above the tables and three hang over service. The model, pane reflections and [counter highlights](register.md) use the same fixture positions. The shade changes the bright area seen in a window. For a metal cone the visible source is the small bulb below the reflector. A globe emits across its shell, with a brighter center and a shadow below its collar. The reflected ray follows the pane when someone swings the front door open.

For each new camera view, the room pass uses depth to estimate which surfaces face the light. A globe lights the ceiling above it. A metal cone concentrates light downward. The shelf strips and two menu lamps share an independent task light control. The indirect lighting bake still represents the original room. These local effects approximate spill and reflections. The glass does not mirror moving guests, and pendant lights do not have individual shadow maps.

During service, the room can stay cached. On overcast days and after sunset, the cast pass uses the visible depth and its slope to estimate the direction a shoulder, cheek or sleeve faces. It blends neighboring light directions as the person walks between fixtures. The extra calculation uses the existing texture samples and draw calls. Ordinary sunlight has its own shadow pass.

## Reproducing the checks

Run these small Chromium scenes from the repository root. They verify lamp reflections through moving glass, the brightness profile of all six shades, illumination at the menu and both shelving runs, and the color reaching a moving figure. The last check verifies that movement leaves the room cached.

```sh
node tools/check-pane.mjs
OUT=frames/opal node tools/check-lighting.mjs
FAST=1 OUT=frames/opal-fast node tools/check-lighting.mjs
node tools/actor-light.mjs
```

Compare the same room at different times with the scene loaded once.

```sh
OUT=frames/late-shift node tools/light-study.mjs 7:Sunny:entrance 20:Sunny:entrance 20:Sunny:pendant 20:Sunny:window 20:Sunny:tea
```

Chromium with SwiftShader can exercise both material shaders. It cannot predict frame time on a discrete GPU.
