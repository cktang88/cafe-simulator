# Café Days production and review board

The playable branch is `main`. Verify each change in isolation first. The room render is for things a component check cannot settle, including sight lines, skin, shadows and the proportions of a whole shop. A reviewer other than the implementer should try the feature, send back reproducible issues, then inspect the fixes.

| Priority | Player experience | Next check | Review evidence |
|---|---|---|---|
| 1 | Open a shop, serve, finish a day and keep the save | Independent playthrough, interruptions, impossible orders, imported saves, economics after repeated days | Simulation tests, management workflow and hot/iced prep replay |
| 1 | Build a coherent place | Check the counter, dining room, light, printed identity and furniture from real player angles. Compare the four field studies with the seven original collections. | [127-image study](interior-study.md), GL studio check, seat routes, shelf and material tests |
| 1 | Meet guests and work with staff | Review conversation from guest and cashier distance, eye contact, skin tone, gestures, handedness, clipping and floor contact | Isolated cast frames and rig tests followed by room passes |
| 1 | Navigate without hunting through menus | Judge the setup, paper book, service HUD, receipts, guide and settings with keyboard and touch | Desktop, narrow portrait, landscape and no-WebGL checks |
| 2 | Make the drinks, food and merchandise | Judge stock handoff and manual preparation. Check defaults, custom recipes, seasonal specials, wholesale and staff coverage | Recipe tests, catalog turntable, cup and tool clips |
| 2 | Run the kitchen and stockroom | Tie physical shelves, chillers and ovens to stock and work in progress. Check expiry, oven loading and fulfillment. | Individual room tests and service integration |
| 2 | Keep service responsive | Compare graphics at the same camera before and after each optimization, including cached frames and cleanup | [Software benchmarks](software-rendering.md), probe and station comparisons |
| 2 | Audio and atmosphere | Check music and room mix, interruption, volume and browser unlock behavior, and the license record | Local audio tests and playback in the game |
| 3 | Reproducible release | Refresh loading plates, documentation and references, run clean build, smoke checks and final independent review | Build archive and source link |

## Iteration history

- Doorway review flagged gaps above the storefront, repeat panels and missing window hardware. Added a street, glazing, catches, sill planting, interior prints and connected trim.
- Interior review found a repeated grid of anonymous canisters and featureless wood flooring. Replaced the grid with five individually lit arrangements, added physical worktop cutouts and laid scanned boards.
- Seating review found detached hairpin pads and fixed support lengths. Corrected the bends, ferrules and support heights, then checked all furniture profiles.
- Cast review flagged blown highlights, wide eyes, a two-handed shrug and static gaze. Revised the eye shader, blink timing, gaze and conversation poses. Check again in service with moving staff.
- Shift audit found visitors rarely shopping for a pastry or gift alone. Added explicit purchasing intentions, then checked 100 seeded shifts. Recheck demand under heavy discounts and stockouts.
- Mobile review found hours, finance and gear difficult to discover. The Office now opens a complete directory, and short layouts expose all ten pages.
- Hand preparation review found prompts out of order, weight drift and overly small touch controls. The second pass checked ice after steeping, matching meter and grinder readings, and press or tap input.
- Audio review stepped through all six tracks and the wrap back to the first track in Chromium. Tested pause, resume, interaction before unlock and the two volume controls. The master and all 14 effects also decoded.
- The baking review reproduced an accidental $7.30 purchase on a sideways swipe, a pack quantity retained across ingredients and trays moving during unloading. Reworked the handles, staged rails and shelf hit regions. Repeat review passed 116 rail scenarios, eight WebGL error checks and a complete stock and bakery visit.
- The identity review checked a sheet of 30 paired prints, recovered marks after reloading, and found that clearing a drawing before switching modes lost its recovery state. Recheck the pad, short landscape confirmation and narrow shop names.
- The economic review sold nearly six times as many shirts simply by listing a $99.99 cookie. Reworked intent, prices and the break-even forecast. Now compare staffing at commuter peaks, regulars' substitutions and the cost of recovering an insolvent shop.
- The [two-week trading review](trading.md) exposed a loss hidden by positive cash flow, sold-out pastries after day one and unused perishable stock. Revised the receipt, morning prep and one-day offers. Replayed 560 seeded shifts. Opening plans now show purchases, any price corrections and credit before listing an item.
- The rendering review found repeated context setup during room changes and stale texture handles on graphics recovery. One renderer now serves three rooms. A forced WebGL loss, restoration and full bakery round trip passed in Chromium. The same room now reprints a changed special on both signs.
- Lighting comparisons covered 13 alternative sun paths and seven weather or time samples from one loaded room. Recheck the morning counter, evening street, bakery and crew at the same exposure, then compare the software and full material paths.
