# Kitchen and stockroom

Both rooms use a 5 m × 5 m footprint, a 3.5 m ceiling and a central 1.03 m door. The tiled kitchen and plaster stockroom share a concrete floor, structural timber, copper and brass fittings, a glazed arched opening and a small exterior canopy. Objects are modeled in metres in Three.js. Furniture and fittings use local coordinates so subassemblies can be placed against any wall. Each room batches static geometry by material and supplies camera collision boxes in `userData.colliders`.

The [photographic study](visual-references.md) informed equipment proportions, ingredient storage and bakery layout. The room viewpoints and furnishing arrangement follow the supplied concept references. Each view renders from actual meshes. The room files contain no reference artwork.

## Surface credits

[Poly Haven](https://polyhaven.com/license) and [ambientCG](https://docs.ambientcg.com/license/) release these source assets under CC0. Texture maps were resized and converted to local WebP files in `public/back`. The suffixes d, n and r indicate base color, tangent-space normal and roughness. Roughness came from the green channel of a packed ambient occlusion, roughness and metalness map when available.

| Local map | Source | Creator |
| --- | --- | --- |
| wood | [Dark Wood](https://polyhaven.com/a/dark_wood) | Dimitrios Savva, Dario Barresi, Rico Cilliers |
| plaster | [Plastered Wall 03](https://polyhaven.com/a/plastered_wall_03) | Rob Tuytel |
| concrete | [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) | Dimitrios Savva, Rico Cilliers |
| linen-n | [Rough Linen](https://polyhaven.com/a/rough_linen) | colormass, Rico Cilliers |
| marble-d | [Marble 012](https://ambientcg.com/view?id=Marble012) | ambientCG |
| steel-r | [Metal 032](https://ambientcg.com/view?id=Metal032) | ambientCG |

The [shared café HDR](materials.md) supplies indoor image-based lighting. The remaining ceramic tile, cloth, rug, brushed-steel normal, marble roughness, flour, crumb and leaf maps are original seeded patterns. Recreate them with `node tools/backMaps.mjs`.

## Lighting and inspection

Geometry receives direct light through the window and local light from fixtures. Static contact shadows and diffuse illumination use cosine-weighted hemisphere rays against a triangle scene in [Embree 4](https://www.embree.org/). The baker samples two rectangular windows and globe fixtures, tracks visibility, and integrates two diffuse bounces using each material’s average linear reflectance. Three bytes per vertex store the RGB multipliers. The single-channel format remains available for ambient occlusion alone. Direct sun and specular highlights remain live. Rebuild the lighting after changing static geometry. The baker needs a C++17 compiler, OpenMP and the Embree 4 development library, and accepts `EMBREE_INCLUDE` and `EMBREE_LIBRARY` for nonstandard installation paths. The game uses the committed binary data and runs without those native dependencies.

~~~sh
node --import tsx tools/bakeBack.mts
node --import tsx --test src/world/back*.test.ts tools/bakeBounce.test.ts
~~~

For a quick visual check with a local bare-three checkout, set `BARE_THREE` to its folder and run from the repository root.

~~~sh
ROOM=kitchen node --import tsx "$BARE_THREE/bin/shot.mjs" tools/backPreview.mts kitchen.png 960 540 --backend=hq --three=core --tm=aces --exposure=1.05
ROOM=stock node --import tsx "$BARE_THREE/bin/shot.mjs" tools/backPreview.mts stock.png 960 540 --backend=hq --three=core --tm=aces --exposure=1.05
~~~

The optional `EYE` and `TARGET` variables accept comma-separated XYZ values in metres.
