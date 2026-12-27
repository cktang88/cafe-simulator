# Standing guests at the register

[The character library](people.md) has two adult motion rigs. The named visitors who share one rig used to have nearly identical eye heights. A measurement at the register found 198 of the 208 portrait guests within two pixels of one of two horizontal lines.

## What changes with a visit

The customer's name and party position determine a repeatable build. A walk-in, their companion and a later visitor with the same first name can have different proportions. The same visitor keeps those proportions on the next visit. There is no save migration.

[The fit](../src/world/guestBuild.ts) changes six local bone offsets after the motion mixer runs. The offsets move the shoulders and head together while keeping the eye spacing, hand size and limb lengths captured in the source. Clothing follows the same bones. The feet retain the recorded pose. No bone search, new geometry or random draw is needed during an ordinary standing frame.

The change in standing eye height is bounded by 54 mm above or below the original rig, with a shoulder width adjustment of at most 30 mm across the full frame. The adjustment fades with the sit animation. At the table each guest uses the original seated proportions to keep the hands, knees and feet aligned with the existing chairs, tables and props. There is no individual leg length adjustment or new seated body shape.

Shared equipment stays fixed. Someone taller leans farther toward a tray. Someone shorter rolls their wrist a little more around a bag handle as it comes off the shelf. After pickup each parcel travels at a height relative to its carrier's shoulders.

## Measurements and references

The [Penn State OPEN Design Lab ANSUR II archive](https://www.openlab.psu.edu/datasets/ansur2/) publishes two adult military samples. In the [female sample](https://tools.openlab.psu.edu/publicData/ANSUR_II_FEMALE_Public.csv) and [male sample](https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv), the slope of shoulder height against stature is approximately 0.88 and 0.89. For shoulder breadth the slopes are 0.16 and 0.15. The fit uses 0.88 and 0.15 to relate changes in these dimensions, with an independent variation in width.

These measurements inform the relative adjustments only. Civilian adult height ranges are considerably wider, as shown in [NHANES 2021–2023, table 7](https://www.cdc.gov/nchs/data/series/sr_03/sr03-050.pdf). The simulator constrains each rig's range to keep its reach usable at one fixed counter.

## Reproducing the checks

The Node tests read the real skeletal transforms and animation targets in the shipped GLBs. The browser checks use Chromium without a WebGL context or a room build. Set `CHROME` if Chromium is installed outside `/usr/bin/chromium`.

```sh
node --import tsx --test src/world/{guestBuild,wardrobe,carryOrder,pickup}.test.ts
node tools/people/check-stature.mjs
node tools/people/check-features.mjs
node tools/people/check-pay.mjs
ROSTER=1 PICKUP=1 node tools/people/check-carry.mjs
ROSTER=1 PICKUP=1 BESIDE=1 node tools/people/check-carry.mjs
ROSTER=1 node tools/people/check-carry.mjs
GUEST_NAME='Chris B.' PICKUP=1 BESIDE=1 node tools/people/check-carry.mjs
```

The standing check takes 76 samples at 50 ms intervals, with the guest speaking for the first 53. Each guest contributes one median eye height. On the 1,000 × 620 order camera the number of guests within two pixels of their original row fell from 198 to 29. The check also verifies that the eyes stay in frame at 390 × 844 and 360 × 640.

| Source rig | Guests | Original eye row in pixels | New eye height range in mm | Largest count in a five-pixel band |
| --- | ---: | ---: | ---: | ---: |
| F | 104 | 264 | 1,558–1,650 | 20 |
| M | 104 | 237 | 1,624–1,721 | 20 |

The carry check measures a single hot latte, a tray of three iced matchas, a bagged mug and a seated espresso order. `ROSTER=1` covers the 208 portrait names. `GUEST_NAME` can also select an individual from the larger neighborhood roster, including surname initials.
