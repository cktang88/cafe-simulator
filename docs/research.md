# Running a neighborhood café

**Design brief, 26 December 2026** · [Photographic field guide](visual-references.md)

The most useful test of a café simulation is whether the owner can explain a bad Thursday and make a better decision on Friday. If a special sold out, was the bottleneck milk, time at the bar, seats, or an underpriced item? Three questions organize the design.

1. **Before opening, what can I afford to promise?** Pick a recognizable identity, a small profitable menu, enough stock, a bake plan and staffed hours. Offer defaults the player can immediately change.
2. **During service, what deserves my attention?** Show the next guest's order, how long they have waited, the work already assigned, stock constraints and a reason to intervene. Automate repeat work. Leave room for craft.
3. **After close, what will I change?** Reconcile cash and consumption separately. Compare popular items, waste, missed guests, reviews and staffing. Make tomorrow's decisions reversible where possible.

This is a design and tuning reference. The commercial examples, operating benchmarks, proposed tests and illustrative scenarios are separate from the game's feature list. Game prices, recipes, incident rates, wages and elapsed time are abstractions for a fictional business. Real operators need their own local safety, accessibility, employment and accounting guidance.

## What real shops reveal

### Drinks with different kinds of work

[Peet’s menu](https://www.peets.com/pages/menu) groups hot and cold coffee, tea, specialty beverages and baked food. A seasonal flavor can cross coffee, matcha and chai, yet an iced matcha and a hot espresso require different work. A compact editor can represent that breadth by combining a base, compatible temperatures, flavor, finish and price. Keeping the base visible after a rename protects order readability.

| Order family | Observed method | Playable abstraction and tradeoff |
| --- | --- | --- |
| Espresso and Americanos | Blue Bottle’s [long pull](https://bluebottlecoffee.com/us/eng/brew-guides/single-origin-espresso) gives one example of 20 g in and 40 g out in 28–32 seconds. Its [ristretto](https://bluebottlecoffee.com/us/eng/brew-guides/espresso) uses the same dose with a smaller yield. | Count a dose and a brief extraction. Animation can show grind, level tamp and a thin stream. Adding water changes strength without spending another dose. |
| Cappuccino, flat white and latte | Aeration gives way to a rolling whirlpool, then a polished pour in the [milk steaming guide](https://bluebottlecoffee.com/us/eng/brew-guides/milk-and-art). | Change milk volume, foam and finish. A cold latte needs ice and cold milk. Swapping to oat changes both the stock line and the cost. |
| Filter and iced coffee | [Hand-poured coffee](https://bluebottlecoffee.com/us/eng/brew-guides/pour-over) uses a bloom and timed pours. [Hot over ice](https://bluebottlecoffee.com/us/eng/brew-guides/hot-over-ice) budgets for melting ice and takes roughly two minutes in this recipe. | A prepared pot can be served much faster than a hand pour. Keep the visible action appropriate to the method. |
| Cold brew | The [Hario bottle method](https://bluebottlecoffee.com/us/eng/brew-guides/cold-brew-bottle) steeps 55 g of coffee in 700 mL water over eight hours. | Stock ready-made concentrate so service can be fast. A rush depletes a distinct supply and never requires an eight-hour wait at the counter. |
| Matcha | Ippodo’s [usucha](https://ippodotea.com/blogs/recipes-to-brew-japanese-tea/usucha-thin-matcha) uses 2 g. Its [hot](https://ippodotea.com/blogs/recipes-to-brew-japanese-tea/matcha-latte-recipe) and [iced](https://ippodotea.com/blogs/recipes-to-brew-japanese-tea/iced-matcha-latte) lattes sift 3 g and whisk with 80 °C water in a rapid M motion for 15 seconds. | Show a bamboo whisk, textured foam and a ceramic bowl. Warm milk joins the hot version. Pouring over cold milk and ice gives the iced drink a visible green layer. |
| Tea, chai, cocoa and fruit drinks | The retail menu above separates infusions, blended drinks and seasonal additions. | Give steeped tea, a concentrate, a chocolate mix and a blended fruit drink different ingredient draws and work times. A non-coffee offer can keep a group together. |

These are individual brewers' recipes. Whole order time also includes preparing the vessel, moving between stations and handing off. Keep simulated minutes distinct from seconds at the screen.

### A credible mix of guests

The US National Coffee Association's [June specialty survey release](https://www.ncausa.org/newsroom/Specialty-Coffee-Consumption-Remains-at-Record-High) places chocolate, caramel or brown sugar and vanilla among popular flavors. Its [September release](https://www.ncausa.org/newsroom/NCA-Coffee-tops-beverage-charts-again-specialty-coffee-hits-new-high) reports cold coffee among 21% of past-day coffee drinkers in June versus 17% in January. These are people surveyed, who may have had several kinds of coffee. They give directional cues for flavor and weather, with considerable uncertainty about any one shop's transactions.

Model the reason for a visit separately from a person's appearance. The same regular can be on their way to work one day and bring friends on a weekend. Use preferences, time of day, budget, party size, weather, patience, known favorites and available seats to vary behavior. Let the guest communicate what matters before an irreversible decision.

| Visit | Observable clue | Decision pressure | Graceful fallback |
| --- | --- | --- | --- |
| Early commuter | To go, simple repeat order, train soon | Delay may cost the whole sale | Assign a fast preparer and leave the pickup edge clear |
| Study session | One person, a drink and long dwell | A seat is occupied after payment | Offer a stool or a small table and keep a clear route past it |
| Friends or family | Several items, wants to sit together | A mixed order lasts longer and may not fit | Offer takeaway when seats run out |
| Caffeine-sensitive guest | Requests decaf | Stock may be unavailable | Offer an appropriate alternative with consent or decline |
| Returning neighbor | Remembers a favorite or a prior delay | Retaining trust can outweigh one upsell | Keep a reliable staple and explain any change |
| Passing shopper | Browses a mug or tote while waiting | Cash tied up in retail inventory | Start with a small run and reorder proven sellers |
| Office group | Larger order near a rush | Dedicated labor might displace walk-ins | Estimate the wait before accepting a large commitment |
| Heatwave visitor | Asks for cold drinks | Milk, ice, fruit and concentrate deplete together | Promote a cold option based on a different ingredient |

[David Maister's waiting-line essay](https://davidmaister.com/articles/1/52/) proposes that acknowledgment, uncertainty, explanations and perceived fairness change how long waits feel. Treat these as hypotheses. A named ticket moving through waiting, preparation and pickup tells a more credible story than an unexplained countdown. A delayed order should show a cause, a cost and a recovery path. A single missed sale can hurt ratings and revenue without erasing the café.

### Crowding, service capacity and staffing

[Little's law](https://web.mit.edu/urban_or_book/www/book/chapter4/4.4.html) connects long-run averages for a stable system. Match the populations and time units exactly.

- If the café completes 12 dine-in guests per hour and they occupy seats for 30 minutes on average, mean occupancy is about six seats. Groups and bursts make six seats an unreliable peak capacity. Count people here, including every member of a group.
- If 18 tickets per hour finish and each spends an average of five minutes in the service system, mean work in the system is 1.5 tickets. Count tickets here. If guests abandon, include their time and exits consistently or analyze them separately.
- A station taking three minutes of exclusive work per ticket can complete at most 20 such tickets an hour. At 18 arrivals an hour it has very little spare capacity. Long jobs or a burst can produce a queue even though the daily average looks safe. An ad can raise traffic and lower satisfaction on the same day.

The [BC Cook Articulation Committee's staffing chapter](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/factors-affecting-working-performance/) describes training, staggered shifts, equipment constraints and call-outs. The [US Bureau of Labor Statistics](https://www.bls.gov/ooh/food-preparation-and-serving/food-and-beverage-serving-and-related-workers.htm) reports a May 2025 median of $15.24 per hour across a broad food and beverage serving occupation group. This is a scale reference. Individual jobs and jurisdictions vary.

A barista, cashier and cross-trained employee should each reduce a different constraint. Expose paid hours, estimated wage bill, current assignment and training benefit. Scheduling someone only for the rush makes more sense than rewarding headcount by itself. A clock change should immediately show which staff hours overlap with opening. A person already serving at close needs a clear handoff rule.

### Inventory, baking and waste

A small shop can use the same principles as a larger kitchen with far fewer player actions. The BC textbook describes [inventory counts and purchasing](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/basic-inventory-procedures/), [standard portions and recipe cost](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/controlling-food-costs/) and [scaling recipes](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/convert-and-adjust-recipes-and-formulas/).

1. Track stock in units that match recipes. Order in supplier packs. For two ingredients, the number of complete portions is the smaller of the two available quantities divided by their per-portion use, rounded down.
2. Reserve available quantities for accepted work. A simultaneous staff and player order should never consume the same last serving. A cancellation before prep should release the reservation. Discarded ingredients after prep belong in waste.
3. Consume earlier-expiring stock first. A fresh delivery must leave older lots' expiration dates intact. Order up to a target based on expected use and delivery timing. Show the case rounding and its cost.
4. Scale an entire tray at once. Transform a measured recipe into one timed batch and then into independently sellable pieces. A six-cookie batch using one egg is practical even though a single cookie uses one sixth of an egg. Bake once, sell by piece, count unsold pieces at close.
5. Differentiate the work. [Fat changes tenderness, handling and staling](https://opentextbc.ca/ingredients/chapter/functions-of-fat-in-baking/) and [yeast changes dough](https://opentextbc.ca/ingredients/chapter/yeast-in-baking/). Real laminated dough requires multiple stages. Combining preparation, proofing and baking into a short timer is a deliberate time compression. Cost a filling or finish alongside the base.
6. Record both waste quantity and value. The [National Restaurant Association](https://restaurant.org/education-and-resources/resource-library/control-your-food-waste-to-reduce-rising-costs/) discusses tracking excess production. The [EPA's Wasted Food Scale](https://www.epa.gov/sustainable-management-food/wasted-food-scale) prioritizes prevention. Reducing tomorrow’s batch can matter more than discounting every evening.

**Safety boundary.** The [FDA 2022 Food Code](https://www.fda.gov/food/fda-food-code/food-code-2022) is a model code. Sections 3-501.16–18 cover holding, date marking and disposal for applicable foods. Section 3-602.12 addresses written allergen notification for unpackaged items. Local adoption and exceptions matter. Simulated shelf lives and generic ingredient buckets cannot establish food safety. A milk substitution alone cannot establish that the complete order is allergen-free. Keep explicit ingredients visible and avoid safety assurances.

### Price, cash and the cost of a slow day

The BC guides to [menu engineering](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/describe-the-principles-of-menu-engineering/), [operating budgets](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/operating-budgets-and-income-statements/) and [point-of-sale reporting](https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/interpret-point-of-sale-information/) connect portions, sales mix, labor and purchasing.

| Measure | Calculation | What the player learns |
| --- | --- | --- |
| Unit contribution | Selling price less variable item cost | What one more sale puts toward fixed costs |
| Expected contribution per order | Sum each order type's contribution weighted by its expected share | The difference between a busy low-margin menu and a profitable mix |
| Break-even orders | Fixed costs including committed shift wages divided by expected contribution per order, rounded up | How many orders are needed. If contribution is zero or negative, higher volume alone cannot fix it. |
| Inventory used, at cost | Starting inventory plus purchases less ending inventory, including prepared goods | Check against items sold, spoiled, comped or otherwise removed |
| Cash change | Receipts plus borrowing less cash purchases, payroll, rent, ads, investment and debt payments | Whether the next order of supplies is affordable |
| Operating result | Sales less consumed goods, spoilage and relevant operating costs | The effect of today's sales even if supplies were purchased yesterday |

**Worked illustration.** An $18 pack of 900 g of beans costs $0.02 per gram. A drink using 18 g of beans, $0.40 of milk and $0.17 of packaging costs $0.93. At $4.75 that leaves $3.82. A day with $52 fixed overhead and four paid hours at $15 requires 30 of these drinks to cover $112, using the [SBA break-even method](https://www.sba.gov/counseling/plan-your-business/#breakeven-point). A $0.50 discount raises that threshold to 34 drinks. A $38 ad needs ten extra full-price drinks just to recoup its own price, assuming spare capacity and unchanged costs. These figures exclude taxes, tips, waste, owner compensation and other real costs.

Buying the $18 pack reduces cash immediately. Using a dose later recognizes $0.36 of ingredient cost. Deducting both from the same cash result charges twice. Financing similarly raises cash while creating a liability. Comparing yesterday’s balance to today’s cash receipts alone can mislead the owner.

### Retail, identity and promotion

[Verve’s goods catalog](https://www.vervecoffee.com/collections/goods) pairs mugs and cold tumblers with hats, shirts and other branded goods. Differentiate the price tag, wholesale cost, stock and display of each design. The same mark should stay legible on a small cup and a large sign. Give the name room to wrap, preview contrast on fabric and vary printing scale with the object. Retail stock ties up cash for longer than an espresso dose. It should survive closing and replace only the inventory actually sold.

The [SBA marketing guide](https://www.sba.gov/counseling/manage-your-business/#marketing-and-sales) emphasizes a target, cost and measurable outcome. The [National Restaurant Association's loyalty discussion](https://restaurant.org/education-and-resources/resource-library/what-makes-a-good-restaurant-loyalty-program/) suggests targeting slower times and watching the margin impact of rewards. A neighborhood flyer might affect passing traffic. An office tasting might bring larger parties. A loyalty card should change the chance of a return. Compare incremental contribution against spend, allow promotions to expire and keep a visible record of cost and duration.

## Comparative survey of café and service games

The 28 entries below come from the linked developer or publisher descriptions on Steam. This is a purposive sample of management, manual preparation, narrative and adjacent food-service games. Some listings describe announced features or a forthcoming PC edition. They document what a product emphasizes. They do not verify the quality or current availability of every feature. The last column proposes an independent design response.

### Planning the business

| Listing | Emphasis in the listing | Practical lesson |
| --- | --- | --- |
| [Espresso Tycoon](https://store.steampowered.com/app/1543280/) | Market preferences, 3D drink editor, staffing, supplies, budgets and ads | Connect recipe choices to which guests actually buy them. |
| [Coffee Shop Tycoon](https://store.steampowered.com/app/370060/) | Roasting, packed beans, seasonal drinks, competition and marketing | Let the same identity appear across several sellable goods. Keep an accessible baseline recipe. |
| [CoffeeBiz Tycoon](https://store.steampowered.com/app/674370/) | Kiosks, location, promotion, cash risk and customer types | Expose why a customer segment is underserved before asking for investment. |
| [Beans: The Coffee Shop Simulator](https://store.steampowered.com/app/549240/) | Brand positioning, furnishings and food or drink combinations | Treat a name and color as the beginning of a coherent shop, with visible product previews. |
| [Cafe Owner Simulator](https://store.steampowered.com/app/1498140/) | Renovation, bills, hiring, repairs, inspections and loans | Convert occasional disruptions into finite decisions with a recovery path. |
| [Cafe Simulator, app 2384980](https://store.steampowered.com/app/2384980/) | Brewing tools, furniture, recipes and competing cafés | Make an upgrade affect one legible constraint such as capacity or comfort. |
| [Cafe Simulator, app 2162570](https://store.steampowered.com/app/2162570/) | Announced supplier relationships, staff promotion and menu variety | Explain where goods come from and what happens when a supply runs out. |
| [Chef: A Restaurant Tycoon Game](https://store.steampowered.com/app/886900/) | Recipe creation, menu positioning, furnishing and staff | Let price, base and add-ons produce visible consequences for a customized recipe. |

### Running service

| Listing | Emphasis in the listing | Practical lesson |
| --- | --- | --- |
| [Barista Simulator](https://store.steampowered.com/app/1694510/) | Machines, numerous recipes, skill and hiring | Show the equipment and sensory change associated with the order. Let trained hands take over. |
| [Coffee Express: Barista Simulator](https://store.steampowered.com/app/3044520/) | First-person grinder and portafilter use, multi-step preparation | Preserve a few satisfying actions at the station. Avoid compulsory tool transfers on every sale. |
| [CoffeeShop Simulator](https://store.steampowered.com/app/3162390/) | Drink feedback, till and pass, table use, last orders and reporting | Distinguish starting work from handing off and draining the queue after close. |
| [Coffee Shop Simulator](https://store.steampowered.com/app/2127130/) | Fast preparation, pre-made pastries and specialized staff | Let a player specialize in drinks and sell simple food before experimenting with custom baking. |
| [Cup and Counter](https://store.steampowered.com/app/4453300/) | Task assignments, stock timing, freshness, rent and price | Show which employee owns a ticket and what that prevents the owner from doing twice. |
| [The Roast](https://store.steampowered.com/app/3561900/) | Timing, pastry sourcing, menu pricing and fixed costs | Let food enlarge the order while preserving a cost for every extra item. |
| [Bakery Cafe Simulator](https://store.steampowered.com/app/3444080/) | Raw material ordering, food preparation, renovation and waiting customers | Separate ingredients, batches in the oven and products in the display case. |
| [Boba Cafe Simulator](https://store.steampowered.com/app/3683770/) | Tea, fruit and topping preparation, automation, marketing channels | Expose shared ingredients across drink families. Measure the cost of traffic growth. |
| [Morning Brew](https://store.steampowered.com/app/3164570/) | Grow a small space, place furnishings and serve baked goods and coffee | A small opening layout can still offer meaningful rearrangement and visibility into the kitchen. |
| [Coffee Caravan](https://store.steampowered.com/app/2649080/) | Daily recipe selection, patience, equipment and high-value orders | Let complex orders use more of the same scarce production time as inexpensive staples. |
| [PlateUp!](https://store.steampowered.com/app/1599600/) | Equipment placement, linked automation, recipes, seating and patience | Give repeated work a sensible automation route. Let capacity and work speed interact. |

### Character, pace and place

| Listing | Emphasis in the listing | Practical lesson |
| --- | --- | --- |
| [Cafe Master Story](https://store.steampowered.com/app/2427100/) | Specials, familiar faces, set meals, counters and tables | Spotlights and complementary food can redirect existing demand. |
| [Cat Cafe Manager](https://store.steampowered.com/app/1354830/) | Renovation, local relationships and staff | A recurring guest or employee needs continuity across days. |
| [Coffee Talk](https://store.steampowered.com/app/914800/) | Listening, responses through drinks and music | Give a short line of dialogue enough context to inform a serving decision. |
| [Good Coffee, Great Coffee](https://store.steampowered.com/app/4946350/) | PC listing highlights distinct customer stories, latte art and sound | Use a recognizable finish and sound cue for a successful drink. |
| [Tailside](https://store.steampowered.com/app/2922570/) | Unhurried play, daily stories, decorating and skills | Planning should allow browsing without the fear of losing customers. |
| [Pixel Cafe](https://store.steampowered.com/app/2409360/) | Timed service, changing workplaces and character stories | Vary demand and context before adding harder hand motions. |
| [Not Monday Cafe](https://store.steampowered.com/app/3167540/) | Staff handle idle service and owners customize the shop | Keep the business intelligible when the owner does not personally pull each shot. |
| [Lost Abroad Café](https://store.steampowered.com/app/2236490/) | Clarifying incomplete orders and providing optional help | Keep an explicit ticket alongside conversational requests. |
| [SIMULATTE](https://store.steampowered.com/app/1859640/) | Customer’s-eye exploration of a café | Check seating, queue and handoff from the guest’s viewpoint as well as the bar. |

## What players raised

To check the risk of repetitive work, I sampled the first English-language page of each recommendation type on Steam Community for ten titles on 26 December 2026. Each pair below links to the two sampled feeds. There were ten recommended and ten non-recommended cards per title, except for three non-recommended cards for Cafe Master Story. That gives 100 recommended and 93 non-recommended review texts. The feeds change over time.

- Espresso Tycoon · [recommended](https://steamcommunity.com/app/1543280/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/1543280/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Barista Simulator · [recommended](https://steamcommunity.com/app/1694510/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/1694510/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Coffee Shop Tycoon · [recommended](https://steamcommunity.com/app/370060/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/370060/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Bakery Cafe Simulator · [recommended](https://steamcommunity.com/app/3444080/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/3444080/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Cafe Owner Simulator · [recommended](https://steamcommunity.com/app/1498140/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/1498140/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Cafe Master Story · [recommended](https://steamcommunity.com/app/2427100/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/2427100/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Coffee Caravan · [recommended](https://steamcommunity.com/app/2649080/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/2649080/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Tailside: Cozy Cafe Sim · [recommended](https://steamcommunity.com/app/2922570/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/2922570/negativereviews/?browsefilter=toprated&filterLanguage=english)
- Cat Cafe Manager · [recommended](https://steamcommunity.com/app/1354830/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/1354830/negativereviews/?browsefilter=toprated&filterLanguage=english)
- PlateUp! · [recommended](https://steamcommunity.com/app/1599600/positivereviews/?browsefilter=toprated&filterLanguage=english) / [non-recommended](https://steamcommunity.com/app/1599600/negativereviews/?browsefilter=toprated&filterLanguage=english)

I counted a review once per matching row. The search ignored letter case and matched whole words. An asterisk permits continuing letters or other word characters. Categories can overlap. I also checked snippets around recurring complaints to distinguish coffee grinding from repetitive tasks, and excluded `grind*` from the repetition search.

| Mentioned words | Recommended, n = 100 | Non-recommended, n = 93 |
| --- | ---: | ---: |
| recipe, ingredient, drink or menu, including plurals | 39 | 25 |
| `decor*`, `customi*` | 31 | 22 |
| cozy, cosy, `relax*` | 25 | 14 |
| bug, bugs, buggy, `crash*`, `glitch*` | 20 | 28 |
| UI, UX, interface, button or control, including plurals for the last three | 8 | 23 |
| `repet*`, `tedio*`, tedium, `monoton*` | 9 | 15 |

A word match measures discussion. It can be praise, a criticism, an unrelated use or even a denial of a problem. These recommendation groups were deliberately sampled separately. Counts cannot estimate the share of all players who liked a game, disliked a feature, or experienced a defect. No attempt was made to control for review length, game version, hardware or duplicate authors.

Several concrete complaints were more useful than the counts. Reviews described ordering every ingredient again, remaking a complex creation after a trend change, waiting for an upgrade to skip an action, control prompts clipping, spending too many clicks to navigate and losing a day's progress. Others described satisfaction in discovering combinations or slowing down to make a drink. The actionable compromise is to leave craft available and make repeated work cheap.

## Priorities for playtesting

| Priority | Scenario | Evidence of a good result |
| --- | --- | --- |
| 1 | Open a new shop using only defaults, then customize the next day. | The first sale teaches the interaction. Name and mark survive a reload. Later edits preserve prior receipts. |
| 1 | Two workers want the last serving. One order also contains a pastry. | A single reservation wins. The losing order can be resolved. Stock, cash and waste agree. |
| 1 | Start with one owner, then hire help for the rush. | The owner can tell who is busy, how many orders were completed and whether wages paid off. |
| 1 | Go through closing with work in progress and reload. | No new arrivals after hours. Completed sales, wages and rent apply once. Outstanding work has an explicit outcome. |
| 1 | Test a low-cash day with fixed expenses. | A recovery path exists and does not manufacture inventory or label debt as sales. |
| 2 | Promote a specialty during a heatwave and compare with a quiet day. | Demand, recipes, ingredient depletion and customer feedback tell the same story. |
| 2 | Rearrange a small room for groups, then for long solo visits. | The display and seat count agree. Crowding changes who can stay. |
| 2 | Run a profitable shop for a week. | Routine days require few clicks, recurring guests retain a history and an incident occasionally changes the plan. |
| 2 | Use a small phone and a desktop with reduced motion and muted audio. | Prices, urgency, action results, stock warnings and report controls remain legible without sound or precise gestures. |

