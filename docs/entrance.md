# Shop entrance

The café has two outward-swinging doors. Facing the street from inside, the left door admits guests and the right door lets them leave. Each leaf turns independently. The approach and hold logic lives in [doorMotion.ts](../src/world/doorMotion.ts). The glazed doors, pulls, lock, kick plates and stops live in [doorway.ts](../src/world/doorway.ts).

## Fit and finishes

- The pivots sit 914 mm either side of the centre. Each timber leaf is 906 mm wide. Overlapping flexible seals close the centre joint. A sweep reaches the stone threshold and a reduced heel clears the jamb on opening.
- Recessed top and bottom pivots suit the overhead operators and keep the route outside the room clear of a scissor arm. The sensor sits above the join. Its casing and the lock are visual details. The game controls opening automatically.
- The grain runs lengthwise on each rail and stile. Splayed stops and glazing beads cover the joint and soften grazing highlights. The clear panes reflect the pendant lights.
- Each pull has a 390 mm span between fixing centres. Twin rosettes sit on the solid stile. The metal color and finish follow the fittings in the room, and the bend control sets the return radius. The right door has a key cylinder on the street side, a turn button inside and an edge plate.
- The fixed casings, sensor and pivot shoes share existing material batches in the unbaked details. The two animated leaves use six draws in total. The tests check both paths through the door, the narrow seals and every collection against the existing room bake.

## References

The three café photos are indexed in [interior-sources.json](interior-sources.json). Compare the tall glazed entries at [Tatte](https://tattebakery.com/locations/) on High Street and Pier 4 Boulevard in Boston (`tatloc-19` and `tatloc-22`) and the rhythm of repeated trim at [La Farm](https://lafarmbakery.com/bakeries-and-cafes) (`farm2-09`). The photographs informed the proportions. All the entrance hardware is modelled in Three.js.

The [US Access Board entrance guide](https://www.access-board.gov/ada/guides/chapter-4-entrances-doors-and-gates/) illustrates clear opening, approach space and projecting hardware. The simulated shop is a game environment and has no accessibility certification. The operator references were dormakaba's [swing operators](https://www.dormakaba.com/us-en/offering/products/entrance-systems/swing-door-operators) and [low-energy assemblies](https://www.dormakaba.com/us-en/offering/products/door-hardware/low-energy-swing-door-operators).

For joinery details, compare the different profiles on the [round rosettes](https://www.houseofantiquehardware.com/offset-pull-handle-with-round-rosettes), [wrought brass plates](https://www.houseofantiquehardware.com/door-rosettes-3-inch-wrought-brass), [curved pulls](https://www.houseofantiquehardware.com/asa-10-inch-door-pull), [bronze arches](https://www.houseofantiquehardware.com/solid-bronze-arched-pull-handle) and [iron pulls](https://www.houseofantiquehardware.com/classic-cast-iron-door-pull) from House of Antique Hardware. Its [kick plate guide](https://www.houseofantiquehardware.com/outfitting-your-door-with-a-kick-plate) and [plate collection](https://www.houseofantiquehardware.com/shop-by-type/antique-door-hardware/door-push-kick-plates/door-kick-plates) show fastener positions and edge treatments.

## Review

Run the seal, hardware, light bake and swing checks without launching a browser.

```sh
node --import tsx --test src/world/doorway.test.ts src/world/doorMotion.test.ts src/world/windowGlass.test.ts src/world/house.test.ts
```

For repeatable Three.js frames, set `doors` to the opening fractions for arrivals and departures. The renderer uses the same easing as foot traffic. `focus` sets camera focus distance in metres. Add `FAST=1` to check the software path.

```sh
W=1056 H=660 LOSSLESS=1 OUT=frames/entrance SHOTS='[
  {"name":"closed","camera":[-0.1,1.6,-4.1],"look":[0,1.46,-8],"fov":50,"focus":3.85},
  {"name":"fittings","camera":[0.37,1.36,-7.35],"look":[0,1.154,-8.06],"fov":50,"focus":0.7},
  {"name":"crossing","camera":[0.57,1.43,-5.21],"look":[-0.14,1.42,-8.05],"fov":62,"focus":2.96,"doors":[1,0.49]}
]' node --import tsx tools/light-study.mjs
```
