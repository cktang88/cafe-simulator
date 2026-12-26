# Café surfaces and models

See the [indoor planting study](indoor-planting.md) for the procedural palm, dragon tree, rubber tree and pothos.

The scene uses original Three.js geometry, procedural labels and these [CC0 Poly Haven assets](https://polyhaven.com/license). Local texture maps were resized and re-encoded. The fern combines the original diffuse and alpha channels in an EXT_texture_webp texture. The alpha mask is lossless so fine leaf cutouts match the original. The café HDR supplies environment lighting.

| Local file stem | Source | Artists |
|---|---|---|
| cafe | [Comfy Café](https://polyhaven.com/a/comfy_cafe) | Sergej Majboroda |
| croissant | [Croissant](https://polyhaven.com/a/croissant) | Greg Zaal, Dario Barresi |
| carrot_cake | [Carrot Cake](https://polyhaven.com/a/carrot_cake) | Greg Zaal, James Ray Cock |
| strawberry_chocolate_cake | [Strawberry Chocolate Cake](https://polyhaven.com/a/strawberry_chocolate_cake) | Kuutti Siitonen |
| potted_plant_04 | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock |
| fern_02 | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers |
| walnut | [American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer) | Jenelle van Heerden |
| oak | [Oak Veneer 05](https://polyhaven.com/a/oak_veneer_05) | Jenelle van Heerden |
| floor | [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden, Sergej Majboroda |
| wall | [Clay Plaster](https://polyhaven.com/a/clay_plaster) | Amal Kumar |
| hide | [Brown Leather](https://polyhaven.com/a/brown_leather) | Rob Tuytel |
| marble | [Marble 01](https://polyhaven.com/a/marble_01) | Rob Tuytel |
| brick | [Brick Wall 08](https://polyhaven.com/a/brick_wall_08) | Amal Kumar |
| board | [Wood Table 001](https://polyhaven.com/a/wood_table_001) | Dimitrios Savva, Rico Cilliers |
| timber | [Wood Table Large](https://polyhaven.com/a/wood_table_large) | Dimitrios Savva |
| linen | [Rough Linen](https://polyhaven.com/a/rough_linen) | colormass, Rico Cilliers |
| planks | [Wooden Floor 01](https://polyhaven.com/a/wooden_floor_01) | Charlotte Baglioni, Rico Cilliers |
| lining | [White Planks Clean](https://polyhaven.com/a/white_planks_clean) | Rob Tuytel |
| concrete | [Concrete Floor](https://polyhaven.com/a/concrete_floor) | eye-candy.xyz |

### Continuous stone

The [ambientCG library](https://ambientcg.com/) by Lennart Demes provides two procedural marble sets under [CC0](https://docs.ambientcg.com/license/). These are seamless physically based materials. The same grain continues across the full table cap and wraps the eased edge.

| In the game | Release | Maps |
| --- | --- | --- |
| Marble | [Marble012](https://ambientcg.com/view?id=Marble012) | `vein` |
| Black marble | [Marble023](https://ambientcg.com/view?id=Marble023) | `inkstone` |

The original [012](https://ambientcg.com/get?file=Marble012_1K-JPG.zip) and [023](https://ambientcg.com/get?file=Marble023_1K-JPG.zip) releases are the 1K JPG editions. Extract into `Marble012` and `Marble023` under the same folder and run `node tools/marble.mjs path/to/folder` to rebuild the sRGB albedo, linear roughness and OpenGL normal maps. Poly Haven's jointed stone remains on architectural elements.
