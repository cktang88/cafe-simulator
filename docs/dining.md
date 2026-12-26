# Dining room

## Make a window seat

In **Design studio → Layout**, select the bench at A4. Add another window bench at B4, and the timber sill, upholstered back and toe kick meet between the two bays. C4 extends the run. The left wall works the same way. Turn or remove one bench to break the run into individual seats. Each bay keeps its own fabric, table, occupancy and price.

Choose **Table setting** under **Furniture** for the whole room or in **Layout** for just one piece. A house setting also dresses the windows. The counter flowers follow **Planting**. A botanical motif gives the stems ivory flowers. The table cards carry the current shop mark and the same numbers used on the floor plan.

A wall bench comes with a reading light on its rear ledge. Choose **Table lamp** to move that lamp onto the table. Select a shade, set its width and adjust its warmth. The width shown is the compact fixture's diameter, scaled from the house pendant size. A bare table keeps the wall light. Freestanding tables only have lamp controls while that setting is active.

## Serve a table

Walk up to a seated guest and press **E** or tap **Check on**. The water stand near the pastry case also offers a shortcut to the next party you haven't visited. You can bring a round of water, chat, offer a pastry from stock or ask people to lower their voices. A conversation pauses the clock. Guests respond differently depending on what they're doing, their personality, room noise, the weather and how soon they intend to leave.

In **Hours → House rules**, choose **Table service** to collect dishes or **Self-return** to invite guests to use the tray. The printed sign beside the water crock changes with this rule. The second policy tends to free seats sooner and reduces the base dine-in tip. Some people will still leave their cup behind.

Used places are held briefly between parties. Watch for a saucer, empty tumbler or crumbs. The manager's slip shows the next automatic reset time. A spare employee shortens the wait, especially an all-rounder. A run of waiting tickets slows the team down. To free the place sooner, point at the table and press **E**, or tap **Clear** on the slip. This leaves other diners at a shared table alone. Dish collection and self-return are timed abstractions. You never need to wash individual cups.

## Reference notes

- The shared breakfast bar and pendants in [Elegy Sylvan Park](https://www.elegycoffee.com/pages/sylvanpark) informed the continuous timber cap, the recessed foot and the spacing of lamps. See `sylvan-00` and `sylvan-05` in the [photo index](interior-sources.json).
- The [Tatte gathering photos](https://tattebakery.com/) show intimate tables close together and a clear route past the chair backs. See `tatte-06` and `tatte-07`.
- The [interior study](interior-study.md) records the millwork and paper details at La Farm Bakery and London Bagel Museum. The same wood, brass, ceramic and paper choices carry through to these benches, lights, bud vases and cards.

## Checks

`FAST=1 node tools/check-dining.mjs oak archive canopy` renders a three-bay test against a plain wall. Use `HOUR=20 ARRANGEMENT=lamp VIEWS=setting,bench` to check a small light at night. Add a shade to a collection name, such as `oak:lantern`, to compare the profiles. Leave out `FAST` to use the full material shaders.

`node --import tsx tools/studio.mjs` checks per-piece controls, bench and table light choices, phone layouts, moves, undo and restoration after reload. `WEBGL=1` enables the live preview.

`node --import tsx --test src/world/{banquette,castPath,tableSetting,windowSills}.test.ts` checks guest routes, seam picking, tableware, books, computers, outlets and foliage. The narrow space between tables stays open to the player. A wider bench does not create additional seats.

`node --import tsx tools/policies.mjs` checks that seat counts, policy changes and table clearing work on wide and compact screens. `WEBGL=1 WORKER=1 node --import tsx tools/tour.mjs` captures a real table visit and the vacated table before and after the reset.

The small lamps use an emissive shade, a short additive pool on the supporting surface and a vertex tint for bounce on the adjacent quilt. These approximations avoid extra point lights and dynamic shadow passes. They do not relight moving guests. The six overhead pendants provide the moving cast's principal indoor lighting.
