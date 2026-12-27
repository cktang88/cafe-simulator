# Your first hire

Before opening, go to **Office → Team**. If you already have staff, choose **View applicants**. Compare the two offers on each application. Either button hires that person immediately for the hours shown. The top price covers today. The weekly total assumes they work that shift every day. You can change the days before opening.

![The Team book showing Jo's full and rush shifts, with whole-café break-even estimates on each offer](studies/hiring.webp)

**Hire** books the regular shift. **Rush hire** books three consecutive hours when you expect the most parties per person working, including you. You’ll only see it when it shortens the shift. Once someone covers breakfast, the next suggestion might move to lunch.

### Who takes the next order?

A cashier on shift with a barista or all-rounder greets an ordinary walk-in after 27 simulated seconds. A basic card payment takes about another half minute. Orders for several people take longer to read back. A free barista can begin work on the first drink as the next guest pays. The first lesson, solo work and your selected specials or requests leave you more time to take the ticket yourself. Use **A** for the line or **B** to start several together.

### Can we afford Jo?

On the starting menu, each item leaves about $4.04 on average after supplies. The café owes $52 in rent. Switch between **Wages only** and **Whole café** to see how many items those costs take to cover.

| Shift | Daily wage | Items for Jo’s wages | Items for the café to break even |
| --- | ---: | ---: | ---: |
| Work solo | $0 | 0 | 13 |
| Jo, 7 am to 10 am | $48 | 12 | 25 |
| Jo, 7 am to 3 pm | $128 | 32 | 45 |

Count a latte and a bun as two items even when one person orders both. **Hours** forecasts parties. **Team** estimates how many items you need to sell. A hire can help you serve more orders, but sales still depend on who comes in, what you have in stock and what people buy.

**Whole café** includes existing wages and operating costs. The estimate uses current menu prices, available products and likely takeaway cup use. If you see **No margin**, check your prices and stock.

A stock delivery uses cash today. Its ingredients count toward the cost of each item as you use them. **Finance** tracks cash commitments separately, so a shift can take you over budget even on a profitable day.

### After hiring

Adjust start, finish, role or [working days](trading.md#getting-to-know-your-team) on the shift card. The schedule repeats until you change it. Employees keep their tips. Finishing a late ticket adds paid minutes through the last call. Regular pay and weekly overtime settle at close. Playing [one representative hour](hour.md) still runs payroll for the actual shifts across the day.

In the game, a teammate earns time and a half after 40 hours worked from Monday through Sunday. Jo costs $128 for an eight-hour Monday and $640 for five of those shifts. Seven such shifts cost $1,024, including $128 in weekly overtime. A weekend rota can spread the hours across the team. The [team trial](trading.md#what-the-owner-does-when-staff-need-a-break) shows the cost and how many orders the owner handled.

To replay the comparison, run `FRAMES=frames/hiring node --import tsx tools/hiring.mjs`. It checks eight screen sizes and compares payroll from live and simulated service on the same saved day.
