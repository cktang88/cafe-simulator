# Outside the café

The corner shop looks out onto a fictional neighborhood. The window views combine original geometry with the four [CC0 Poly Haven](https://polyhaven.com/license) materials listed below. The photographs served as references for scale, arrangement and light.

## Texture sources

Each stem under `public/mat` has a diffuse map (`-d`), OpenGL normal map (`-n`) and roughness map (`-r`). The source images were the 1K JPEGs from the [Poly Haven file API](https://api.polyhaven.com/). They were resized to 512, 384 and 192 pixels respectively and encoded as WebP. The street also uses the café's [existing brick and plaster](materials.md).

| Stem | Source | Artist |
| --- | --- | --- |
| `street-brick` | [Red Bricks 02](https://polyhaven.com/a/red_bricks_02) | Rob Tuytel |
| `street-bark` | [Bark Platanus](https://polyhaven.com/a/bark_platanus) | Dimitrios Savva |
| `street-road` | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel |
| `street-stone` | [Rectangular Paving](https://polyhaven.com/a/rectangular_paving) | Dimitrios Savva |

## Visual references

These examples supplement the [café field guide](visual-references.md), especially views 00-022, 39-035, 58-003 and 72-050. The original scenes are on Bleecker Street in Manhattan and in the Brattleboro Downtown Historic District in Vermont. The linked file pages provide original images and complete author information. The separate reference archive includes Wikimedia's 960-pixel thumbnails for study. The game uses no pixels from these photographs.

| Photo | Detail | Credit and license |
| --- | --- | --- |
| [110-046 · Bleeker Street near corner with Sullivan Street Oct 2009.JPG](https://commons.wikimedia.org/wiki/File:Bleeker_Street_near_corner_with_Sullivan_Street_Oct_2009.JPG) | A metal guard surrounds a young street tree. Sloping awnings finish well above a clear passage for pedestrians. | Nick-D · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| [110-047 · Bleeker Street, Greenwich Village, Manhattan, New York (7237384688).jpg](https://commons.wikimedia.org/wiki/File:Bleeker_Street,_Greenwich_Village,_Manhattan,_New_York_(7237384688).jpg) | Warm display lights sit behind dark glazing. Upper stories show just a few lit windows. | Ken Lund from Reno, Nevada, USA · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| [110-065 · Corner of Bleecker and Carmine St (4682752925).jpg](https://commons.wikimedia.org/wiki/File:Corner_of_Bleecker_and_Carmine_St_(4682752925).jpg) | Pale window headers stand out from the red wall. A green canopy wraps around a chamfered corner. | Tony Hisgett from Birmingham, UK · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| [110-122 · Greenwich Village shops.jpg](https://commons.wikimedia.org/wiki/File:Greenwich_Village_shops.jpg) | Black framing around shop windows, bare curbside branches and upper sash windows break up a bright brick wall. | Stonyrun · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| [110-183 · Shops - Greenwich Village (2111007517).jpg](https://commons.wikimedia.org/wiki/File:Shops_-_Greenwich_Village_(2111007517).jpg) | Small adjacent storefronts have individual paint colors, different shades and a common upper window rhythm. | Phil Whitehouse from London, United Kingdom · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| [110-192 · View from Bleecker Street.jpg](https://commons.wikimedia.org/wiki/File:View_from_Bleecker_Street.jpg) | Paving follows the curb. Narrow posts and a line of trees provide a visual measure of sidewalk width. | This magnificent photo was taken by His Imperial Majesty, an Emperor of Emperors · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [111-001 · 80 block Main Street downtown Brattleboro VT August 2023.jpg](https://commons.wikimedia.org/wiki/File:80_block_Main_Street_downtown_Brattleboro_VT_August_2023.jpg) | Awnings, hanging signs and planted barrels project from the storefronts at different levels. | Artaxerxes · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [111-004 · Aston Martin DB11 Brown and Roberts Ace Hardware 182 Main Street downtown Brattleboro VT October 2026 01.jpg](https://commons.wikimedia.org/wiki/File:Aston_Martin_DB11_Brown_and_Roberts_Ace_Hardware_182_Main_Street_downtown_Brattleboro_VT_October_2026_01.jpg) | The warm crown of an autumn tree is much brighter on its sunny edge. A road marking recedes behind the parked car. | Artaxerxes · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| [111-012 · Brattleboro Masonic Lodge 196 Main Street downtown Brattleboro VT November 2023.jpg](https://commons.wikimedia.org/wiki/File:Brattleboro_Masonic_Lodge_196_Main_Street_downtown_Brattleboro_VT_November_2023.jpg) | The overhang shades the porch. Dark low glazing, pale columns and an open stair rail give it depth. | Artaxerxes · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [111-015 · Carter's Little Liver Pills Brattleboro Books 36 Elliot Street downtown Brattleboro VT August 2023.jpg](https://commons.wikimedia.org/wiki/File:Carter%27s_Little_Liver_Pills_Brattleboro_Books_36_Elliot_Street_downtown_Brattleboro_VT_August_2023.jpg) | The low curved shop window meets a strongly recessed entrance. A lantern and hanging planter mark the street corner. | Artaxerxes · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |

## A neighboring block

The eight main shopfronts are fictional. Their projecting signs, aprons, door medallions, print editions, book covers and record jackets are printed together on one sheet. The designs use local Fraunces, Caveat, Cormorant Garamond and DM Sans packages. Run `node tools/street-print.mjs` with Node 24 to regenerate `public/mat/street-type-d.webp`. All 119 printed faces use one draw.

Each frontage has a shallow recess. The florist uses pots and cut stems at varied levels. Wooden crates, produce, tickets and a bottle shelf fill the corner market. Across the road, the display panes reflect an approximation of the café's window rhythm and nearby tree line. The reflected features follow a moving observer. Distant shops and upper floors fade into the next block. The static street uses 20 draws and 88,174 triangles, including the four lowered curbs and the distant buildings.

## People outside

Pedestrians use six reduced, dressed 3D models from the [same MIT-licensed cast and recorded walk cycles](people.md). See [the license](../public/people/LICENSE.txt) and [the conversion script](../tools/people/pavement.mjs). The pavement under their feet changes height at the ramps. Two offset routes keep walkers to the right past one another and follow arcs of different lengths around the corner. Distance along the path sets walk phase. When someone passes out of view, the next visible frame can jump straight to the right point in the stride.

On rainy shifts each umbrella is attached at the grip. The fabric canopy, eight ribs and bent handle share a moving frame and the hand reaches for it. The glass shader applies the same atmospheric perspective to the pedestrians as to the buildings. Rain streaks sit in front of both. Software renderers schedule two walkers and hardware renderers up to four.

## Passing traffic

The crossing sits in a quiet commercial neighborhood. A small hatchback or wagon passes occasionally during service. Drivers slow down in rain and wait before the zebra or the junction if any walker will need the crossing. Their forecasts include walkers who are behind the camera or still loading. The four wheels roll by distance, the brake lamps respond to stopping, and a single translucent road surface carries tire contact, the moving sun shadow and soft lamp pools. The daylight and shadow cues use the existing directional light. The quick walking renderer retains the simpler contact texture.

The lane tests cover 480 passes with two and four walking tracks, including waits, long frame intervals and both travel directions. The café's business random sequence is independent of street movement. The geometry tests also check foot clearance at the ramps, vehicle width, and the lifetime of each reused car. A visible vehicle has eight draws and fewer than 7,600 triangles. Offscreen cars use no draws and a waiting car requests no additional frames.

Run the route, lamp, grip and rendering checks with the following commands.

```sh
node --import tsx --test src/world/sidewalk.test.ts src/world/passers.test.ts src/world/street.test.ts src/world/streetCar.test.ts src/world/traffic.test.ts
node tools/people/check-pavement.mjs
node tools/weather.mjs
FAST=1 node tools/street-study.mjs flowers gallery evening side yield clear crossing
node tools/street-study.mjs flowers yield clear
```

## From the same counter over a year

![Spring at 7, summer at 10, autumn at 4 in the afternoon and winter at 7](studies/seasons.webp)

The two-week seasons that affect drink demand also move sunrise, sunset and the noon sun. Each row reads left to right. The top row shows spring at opening and midmorning in summer. The lower row compares a late autumn shift with a cold winter opening. The customer camera, workrooms and the lighting studies in the design studio use the same calendar.

![The same street at 8 am across spring, summer, autumn and winter](studies/canopy.webp)

The branching follows a tapering main stem with side shoots at staggered heights. Tree locations stay fixed across the year. In spring scattered pink sprays appear on a few trees. Summer brings denser shade. In autumn, amber leaves collect around the guards. In winter the bare branches remain and cease casting leaf shadows. The renderer reuses the same trunks and twig geometry, and shares the seasonal vertex buffers between service and the design studio.

The [NC State Extension Gardener Plant Toolbox](https://plants.ces.ncsu.edu/) provided the following studies. The reference archive retains each photographer’s name and license with the 20 study images.

- [London plane](https://plants.ces.ncsu.edu/plants/platanus-x-acerifolia/) for horizontal branches, peeling bark and emerging buds.
- [American sycamore](https://plants.ces.ncsu.edu/plants/platanus-occidentalis/) for winter silhouette and the contrasting colors of dry leaves.
- [Red maple](https://plants.ces.ncsu.edu/plants/acer-rubrum/) for the wide root flare, vertical habit and deep autumn red.
- [Japanese flowering cherry](https://plants.ces.ncsu.edu/plants/prunus-serrulata/) for the scale of the flowers, clusters and spring foliage.

To repeat the interior views, run the following command after installing the project dependencies and Chromium.

```sh
W=1160 H=667 FAST=1 SHOTS='[{"name":"spring","day":1,"hour":7},{"name":"summer","day":15,"hour":10},{"name":"autumn","day":29,"hour":16},{"name":"winter","day":43,"hour":7,"weather":"Cold"}]' node tools/light-study.mjs
```
