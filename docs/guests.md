# Working, meeting friends and taking a cup to go

## Field notes

Sources checked on 26 December 2026. Reviews are useful evidence about the experience of one guest at one location. Their reports and directory ratings can change. Published percentages and arrival patterns in Café Days are simulation tuning.

| Source | Observation | Design decision |
| --- | --- | --- |
| [Store Street Espresso at Hammersmith](https://laptopfriendly.co/london/store-street-espresso-hammersmith) | Guests mention communal desks, hunting for plugs, and a difference between a pleasant chair and one they can work in for an hour. | Laptop users look for a desk near a socket. A desk without power still works for a shorter stay. |
| [Scootercaffe](https://laptopfriendly.co/london/scootercaffe) | One visitor describes small tables and a quieter part of the café. | A table near the grinder can be a poor reading spot even in a quiet room. Readers prefer daylight and a little distance. |
| [Weirdough Bakery](https://laptopfriendly.co/london/weirdough-bakery) | The directory rates tables, long stays, calls and quiet separately. | Calling, typing and holding a long conversation have different effects on nearby guests. |
| [Tatte Bakery & Cafe in Boston](https://laptopfriendly.co/boston/tatte-bakery-cafe) | Several work-related fields are unknown. The [interior study](interior-study.md) shows observable details of the furnishings. | A photo can inform the furniture. It cannot tell us who is allowed to open a laptop. The owner sets that policy. |
| [SoundPrint venue manager guidance](https://www.soundprint.co/venue-managers-tips) | Drinks equipment near seats can interfere with conversation. The guidance suggests controlling reflections with acoustic treatment. | Soft finishes, acoustic lining and distance from the bar affect the local mix. The quiet rule dampens voices, while espresso service still makes noise. |
| [The Guardian on restaurant noise in London](https://www.theguardian.com/uk-news/2022/jun/24/its-atmosphere-is-noise-of-londons-restaurants-just-part-of-the-charm) | Some guests welcome a buzz while others struggle to follow their conversation. | Individuals have different tolerances. A lively table can make friends happy and send a reader home early. |

## What the owner can change

**Service** allows guests to choose, or restricts the café to takeaway or dine-in orders. A takeaway drink commits a single-use cup and lid for each person. Dine-in drinks use washable vessels. Bags of merchandise can leave even in a dine-in café. The financial report records served parties separately from drink counts. Unserved tickets release their reservations.

**Sharing** keeps a party together. In private mode each table takes one party. Communal mode opens spare seats only on shared tables. Ask first opens a smaller table only if the incoming party and everyone already booked there agree. This includes people still waiting at the counter. Readers and laptop users are less likely to agree. A guest can change to takeaway or leave if a table is unavailable. Current customers keep their bookings when rules change. The floor plan and the guests use the same chair coordinates and rotations. Each duplex outlet serves the two closest desk chairs in its bay, with one usable position at a stool.

**Time and noise** are separate choices. A 45- or 90-minute limit starts at handoff. Off-peak laptops stop new work sessions from 8 to 10 am and noon to 2 pm. Moving calls outside ends ongoing calls and shifts guests to messaging. Working guests may leave early and revise their rating when the room gets noisy. The feedback appears on departure. The sound meter is a relative game scale. It does not estimate a physical sound pressure level or hearing risk.

**Small talk** is optional. Regulars can follow up on a previous conversation, exacting guests care about an accurate read-back, and a commuter in a hurry often appreciates a quick response. Payment remains tied to serving the order. [Characters and recorded motion](people.md) and [audio](audio.md) cover the 3D and sound production.

## Testing a change

Run `node --import tsx --test src/sim/{house,tables,dialogue,incidents}.test.ts` for focused simulation checks. Run `node --import tsx tools/policies.mjs` for phone and desktop controls. `node tools/audio.mjs` checks the browser mix. The [review board](priorities.md) records larger trials.
