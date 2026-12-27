# Café Days

Run a neighborhood coffee shop from behind the counter. Draw a mark, plan the menu and fit out the room. Open the doors, work the bar, call out orders and see who comes back tomorrow.

![The player's view over the pastry case at opening, rendered in Three.js](docs/studies/open.webp)

## Play locally

Use Node.js 24, npm and a current browser with WebGL 2. From the repository root run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The first visit loads the café and the cast. Hardware acceleration helps. There is no separate server to configure or database to start. The game saves in the browser on this origin. **Settings → Export save** gives you a portable copy before switching browsers, changing ports or clearing site data.

## Your first shift

1. Name the café and pick a motif or draw your own. Choose the ink and lettering, then turn the preview cup to see the print. Set up the opening menu and enter the café.
2. Try a test pour at **Espresso bar** or **Tea station**. **Design** opens the room editor before service. Use **Office** to change hours, gear, finances, advertising and house rules.
3. Leave **One hour** selected and open. Play a representative hour with about seven orders in the starting shop. The clock stops for a forecast. If stock runs low, **Review stock** lets you price a delivery and see how many extra orders it could save. **Simulate to close** continues service at your pace with the same stock, crew and equipment. **Keep playing** lets you finish the day yourself. Choose **Full day** before opening for the entire shift with its usual peaks.
4. Choose **Quick prep** or **Make by hand** for your own ticket. **A** takes the line and sends paid orders to free employees. **B** batches several orders on the bar. You can take the rest of the line while drinks are brewing. A guest who has paid waits for their order. A long wait can hurt a review. Names are called automatically and customers can collect on their own.
5. Review sales, cash and bills at close. Choose tomorrow's deliveries and baking, and check coverage for the next shift. The owner can work alone or bring in a team.

### Counter controls

Touch and pointer controls appear on the order slip, portraits and clock. Keyboard shortcuts work with the relevant view active.

| Key | Action |
| --- | --- |
| Enter | Start or serve the selected order |
| A | Take the line, one payment at a time. Keep the current drink in view |
| B | Start the named tickets together after checkout |
| ↑ / ↓ | Change ticket |
| R | Call the selected name again |
| Shift + Enter | Handle the other ready order pinned above the line |
| T / J / H | Talk to the guest, open the journal or read the shift guide |
| Space | Pause or resume |
| 1–6 | Menu, Bakery, Merch, Stock, Team, Office |
| D | Design the room before opening |
| V | Watch the active station and keep working the register. Press V or Esc to return to the counter |
| W | Walk around. Move with WASD, look with the pointer or arrows, interact with E or F, return with C |

### Behind the counter

- [The live hour](docs/hour.md), [your first hire](docs/hiring.md) and [daily trading](docs/trading.md) explain forecasts, budgets, employee cover, recurring orders and receipts.
- [From the till to a table](docs/physical-queue.md) follows people and their purchases through the queue, the doors and the final pickup.
- [Rush-hour review](docs/service-audit.md) follows the queue, simultaneous extractions, cup temperatures, stockouts and the forecast through closing.
- [Guests](docs/guests.md), [dining](docs/dining.md) and [the register](docs/register.md) cover takeout, groups, regulars, noise, cup issues and seating.
- [Drinks and equipment](docs/bar.md), [pastries](docs/pastries.md), [bread displays](docs/bread-displays.md), [kitchen and stockroom](docs/back.md) and [merchandise](docs/merchandise.md) follow the products from prep through collection.

## Build and verify

```sh
npm test
npm run build
npm run preview
```

The TypeScript simulation runs without a renderer. The following checks replay a series of shifts, measure service and compare forecasts. The browser checks use Playwright with Chromium at `/usr/bin/chromium` by default. Set `CHROME` to another Chromium executable if needed. The full playthrough uses the production build.

```sh
node --import tsx tools/economy/hour.mts
node --import tsx tools/featured.mjs
node --import tsx tools/rush.mjs
node --import tsx tools/phone-orders.mjs
WEBGL=1 node --import tsx tools/play-day.mjs
```

### Art direction, implementation and sources

The shop runs in Three.js with a React interface. Models, textures, baked lighting data, music and sound effects ship with the game. The picture above is a capture of the playable room.

- [Business and game research](docs/research.md), [photographic field guide](docs/visual-references.md) and [four café interiors](docs/interior-study.md) describe the references and their influence on the design.
- [Materials](docs/materials.md), [day and evening light](docs/evening-light.md), [planting](docs/indoor-planting.md) and [the street](docs/street.md) cover the environment. The room studies include offline checks with [bare-three](https://github.com/cktang88/bare-three).
- [The cast and recorded motion](docs/people.md) use the Microsoft Rocketbox Avatar Library. Retain the supplied [MIT license](public/people/LICENSE.txt) and [credits](public/people/CREDITS.txt). [Audio](docs/audio.md) lists the original tracks and sound layers.
- [Software rendering](docs/software-rendering.md), [WebGL context handling](docs/renderer-lease.md) and [review notes](docs/priorities.md) describe performance tests and continuing work.
