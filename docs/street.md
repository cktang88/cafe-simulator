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

## People outside

Pedestrians use six reduced, dressed 3D models from the [same MIT-licensed cast and recorded walk cycles](people.md). See [the license](../public/people/LICENSE.txt) and [the conversion script](../tools/people/pavement.mjs). The pavement under their feet changes height at the ramps. Two offset routes keep walkers to the right past one another and follow arcs of different lengths around the corner. Distance along the path sets walk phase. When someone passes out of view, the next visible frame can jump straight to the right point in the stride.

On rainy shifts each umbrella is attached at the grip. The fabric canopy, eight ribs and bent handle share a moving frame and the hand reaches for it. The glass shader applies the same atmospheric perspective to the pedestrians as to the buildings. Rain streaks sit in front of both. Software renderers schedule two walkers and hardware renderers up to four.

Run the route and grip checks with the following commands.

```sh
node --import tsx --test src/world/sidewalk.test.ts src/world/passers.test.ts src/world/street.test.ts
node tools/people/check-pavement.mjs
```
