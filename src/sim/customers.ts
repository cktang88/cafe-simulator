import { bases, campaigns } from './catalog'
import { comfort, occupied, onDuty, seats } from './business'
import { cents, clamp, pick, random, recordLoss, weighted, type LossReason } from './common'
import { drinkStation, timeFactor } from './equipment'
import { freeQty, merge } from './inventory'
import { available } from './products'
import { marketShares, priceTolerance, withinReach } from './market'
import type { Category, Game, Order, Product } from './types'

// A face stays paired with its name when that guest comes back. Prefer fresh
// faces while someone is at the counter and avoid selling twice in one day.
const people = [
  'Ivy Mei Hana Grace Mina Sue Jade Rina Kate Anna Jenny Yui',
  'Ruby Molly Nora Isla Jane Rae Alice Erin Amelia Rose Heidi Violet',
  'Nia Maya Tia Ava Zoe Sasha Mabel Elle Dani Amara Joy Jadea',
  'Noor Zara Mona Leila Azra Rima Hanae Amal Nadia Dina Ines Ayla',
  'Leo Luca Omar Noah Eli Marco Theo Diego Luis Ben Rafa Amir',
  'Kai Ken Jin Jae Eric Aaron Nathan Ren Derek Ethan Andy Ian',
  'Owen Max Toby Finn Adam Paul Milo Jon Josh Jack Harry Dean',
  'Miles Caleb Elijah Andre Chris Tariq Julian Zane Otis Malik Jordan Tyler',
  'Camila Rosa Ana Vera Sofia Elena Maria Luz Paula Carmen Iris Pilar',
  'Clara Lisa Jean Tess Laurel Daisy Eva Julia Deb Beth Claire Nell',
  'Tom Carl David Nick Matt Dave John Peter Benji Henry Joel Richard',
  'Daniel James Ray Allen Frank George Lee Simon Ed Alex Jay Sam',
  'Pearl Lila Gloria Alma Jeanette Louise Ruth Ada June Linda Mary Gail',
  'Albert Arthur Bill Harold Fred Greg Benny Walt Robert Neil Joe Martin',
  'Priya Anya Anika Diya Meera Kavya Tara Mira Riya Asha Sia Pooja',
  'Charlie Oliver Felix Jasper Liam Jude Lucas Hugo Will Connor Ned Colin',
].flatMap((row, portrait) => row.split(' ').map(name => ({name, portrait})))

interface Persona {
  name: string
  likes: Category[]
  patience: number
  dineIn: number
  group: number
  pastry: number
  shop: number
  budget: number // typical price tolerance relative to the product's market price
  quotes: string[]
}

const profiles: Persona[] = [
  {name:'Commuter', likes:['coffee'], patience:14, dineIn:.04, group:.08, pastry:.24, shop:.01, budget:1.21,
    quotes:['My bus is due any minute.', 'Hoping to beat the morning rush.', 'Just a quick stop on my way to work.']},
  {name:'Student', likes:['matcha','tea'], patience:30, dineIn:.74, group:.25, pastry:.23, shop:.02, budget:1.01,
    quotes:['Finals week. I need a little motivation.', 'I heard about this place on campus.', 'I’m working through a reading list.']},
  {name:'Freelancer', likes:['coffee','matcha'], patience:29, dineIn:.89, group:.06, pastry:.36, shop:.04, budget:1.23,
    quotes:['Is there a spot near an outlet?', 'I’m trying to finish a project today.', 'A quiet corner would be lovely.']},
  {name:'Visitor', likes:['tea','other'], patience:28, dineIn:.55, group:.35, pastry:.33, shop:.26, budget:1.38,
    quotes:['I found you on a walk through town.', 'I’m only in town for a couple of days.', 'The hotel around the corner recommended you.']},
  {name:'Office run', likes:['coffee','matcha'], patience:20, dineIn:.03, group:.88, pastry:.19, shop:.01, budget:1.24,
    quotes:['I’m picking up for the team.', 'We’ve got a meeting in a few minutes.', 'Everyone at work is running on empty.']},
  {name:'Foodie', likes:['coffee','matcha','tea'], patience:26, dineIn:.52, group:.21, pastry:.61, shop:.08, budget:1.45,
    quotes:['I like to try something new each visit.', 'It smells incredible in here.', 'I spotted your menu from across the street.']},
  {name:'Neighbor', likes:['coffee','tea'], patience:31, dineIn:.54, group:.13, pastry:.31, shop:.05, budget:1.12,
    quotes:['Just out on my usual walk.', 'What a lovely spot on this block.', 'I had a few minutes before my next errand.']},
  {name:'Family', likes:['other','tea'], patience:23, dineIn:.66, group:.8, pastry:.58, shop:.04, budget:1.14,
    quotes:['We’re off to the park after this.', 'Time for a little family treat.', 'We’re on our way back from the library.']},
  {name:'Shift worker', likes:['coffee'], patience:18, dineIn:.14, group:.09, pastry:.32, shop:.02, budget:1.15,
    quotes:['I’ve been on my feet all day.', 'Squeezing in a quick break.', 'I’ve got a long shift ahead of me.']},
  {name:'Cyclist', likes:['tea','other','coffee'], patience:22, dineIn:.26, group:.29, pastry:.42, shop:.08, budget:1.2,
    quotes:['That last hill was a real climb.', 'I’ve still got a few miles to go.', 'The trail entrance is just down the road.']},
]

const hourlyTraffic = [2.2, 4, 6.3, 8.6, 7.1, 4.8, 4.5, 6.9, 6.2, 4.8, 5.2, 4.7, 3.8, 3.4, 3, 2.7, 2, 1.4]

// A visitor notices the price of a usual order, not the sum of all
// listed products. Compare each item with the suggested price for its
// actual recipe. Category weights keep a rack of shirts from drowning out
// the coffee board. Saturation limits the effect of a single loss leader.
function board(g:Game){
  const stocked=g.products.filter(p=>p.enabled&&available(g,p)>0)
  const menu=stocked.filter(withinReach)
  return {stocked,menu}
}

export function pricingImpact(g:Game){
  const {menu,stocked}=board(g)
  return prices(menu.length?menu:stocked)
}

function prices(menu:Product[]) {
  const weight = marketShares
  const sums = [0,0,0], counts = [0,0,0]
  for (const p of menu) {
    const group = p.temp ? 0 : p.category==='bakery' ? 1 : 2
    const exposure = p.special ? 1.6 : 1
    sums[group] += exposure * Math.log(clamp(p.price/p.suggested,.55,2))
    counts[group] += exposure
  }
  let share=0,weighted=0
  for(let i=0;i<weight.length;i++)if(counts[i]){
    weighted+=weight[i]*sums[i]/counts[i]
    share+=weight[i]
  }
  const index=share?Math.exp(weighted/share):1
  // A 10% price increase reduces expected visits by about 7%. Customers
  // who do arrive may still trade down or decide it exceeds their budget.
  return {index,traffic:clamp(index**-.75,.64,1.22)}
}

export function forecast(g: Game, hour: number): number {
  const weather = {Sunny:1, Overcast:.99, Heat:1.06, Rain:.86, Cold:.96}[g.weather]
  const weekend = (g.day - 1) % 7 >= 5
  const day = weekend ? (hour < 9 ? .66 : hour < 14 ? 1.3 : 1.1) : 1
  const reach = g.campaigns.reduce((boost,p) => boost + campaigns.find(c => c.id === p.id)!.reach, 1)
  const {menu,stocked}=board(g)
  const selection = .84 + Math.min(menu.length, 12) * .01 +
    Math.min(menu.filter(p => p.special).length, 3) * .035
  const {traffic}=prices(menu.length?menu:stocked)
  const reputation = 1 + (g.reputation - 4) * .22
  const room = .86 + comfort(g) / 350
  return cents((hourlyTraffic[Math.floor(hour) - 5] ?? 0) * weather * day * reach * selection * reputation * room * traffic * g.demand)
}

export function nextArrival(g: Game): number {
  const expected = 60 / Math.max(.25, forecast(g, Math.floor(g.time/60)))
  // Two independent jitters create bunched arrivals and occasional lulls.
  return g.time + expected * (.18 + .82 * (random(g) + random(g)))
}

function persona(g: Game): Persona {
  const hour = g.time / 60
  const office = g.campaigns.some(c => c.id === 'office')
  const morning = hour < 10
  const weekend = (g.day - 1) % 7 >= 5
  return weighted(g, profiles, profile => {
    switch (profile.name) {
      case 'Commuter': return morning && !weekend ? 4 : .45
      case 'Office run': return (office ? 3 : 1) * (weekend || hour > 17 ? .2 : 1)
      case 'Family': return weekend || hour >= 14 ? 1.6 : .5
      case 'Cyclist': return g.weather === 'Rain' ? .1 : .7
      case 'Student': return hour >= 11 ? 1.7 : .6
      case 'Shift worker': return hour < 8 || hour >= 17 ? 1.5 : .6
      default: return 1
    }
  })!
}

function customer(g: Game) {
  const atCounter = (name: string) => g.orders.some(o => o.customer === name) ||
    g.guests.some(s => s.customer === name)
  const candidates = people.filter(p => !atCounter(p.name) && g.visits[p.name]?.day !== g.day)
  const unseen = candidates.filter(p => !g.visits[p.name])
  const regulars = candidates.filter(p => g.visits[p.name]?.rating >= 3)
  const returnChance = g.campaigns.some(c => c.id === 'loyalty') ? .56 : .28
  const returning = regulars.length > 0 && random(g) < returnChance
  // The name pool is finite. Reuse the least recent names for new visitors
  // rather than making every guest a regular once the pool has been seen.
  let choices = returning ? regulars : unseen
  if (!choices.length) {
    const oldest = Math.min(...candidates.map(p => g.visits[p.name].day))
    choices = candidates.filter(p => g.visits[p.name].day <= oldest + 1)
  }
  if (!choices.length) choices = people.filter(p => !atCounter(p.name))
  const varied = choices.filter(person => !g.orders.some(o => o.portrait === person.portrait))
  const distinct = varied.filter(person => !g.guests.some(guest => guest.portrait===person.portrait))
  const chosen = pick(g,distinct.length ? distinct : varied.length ? varied : choices)
  return {...chosen, previous:returning ? g.visits[chosen.name] : undefined}
}

function occasion(profile: Persona, p: Product): number {
  // A commuter values speed while someone out on a weekend outing may be
  // looking for a house creation. Preferences are soft, so a small menu works.
  const signature = !!(p.flavor || p.topping)
  switch (profile.name) {
    case 'Commuter': return ['filter','espresso','americano','cold-brew'].includes(p.base) ? 1.8 : signature ? .7 : 1
    case 'Office run': return signature ? .65 : 1
    case 'Student': return clamp(5/p.price,.5,1.7) * (p.temp === 'iced' ? 1.2 : 1)
    case 'Foodie': return signature || p.special ? 1.7 : 1
    case 'Family': return p.decaf || ['cocoa','smoothie','lemonade'].includes(p.base) ? 2 : 1
    case 'Cyclist': return p.temp === 'iced' ? 1.6 : 1
    case 'Shift worker': return p.decaf ? .2 : p.ingredients.beans ? 1.5 : 1
    default: return 1
  }
}

function preference(g: Game, profile: Persona, product: Product, favorite?: string): number {
  const premium = product.price / product.suggested
  const price = clamp(1.25 - (premium - 1)*2, .05, 2.5)
  const popular = product.special ? 2.5 : 1
  const preference = profile.likes.includes(product.category) ? 2.8 : 1
  const familiar = product.id === favorite ? 18 : 1
  const coldChance = {Heat:.89, Sunny:.55, Overcast:.4, Cold:.16, Rain:.25}[g.weather]
  const seasonal = !product.temp ? 1 : product.temp === 'iced' ? coldChance : 1 - coldChance
  const cool=g.weather==='Cold'||g.weather==='Rain'
  const warm=g.weather==='Heat'||g.weather==='Sunny'
  const flavor=(cool&&['cinnamon','chocolate','hazelnut'].includes(product.flavor))||
    (warm&&['berry','rose','citrus'].includes(product.flavor))
  return price * popular * preference * familiar * seasonal * (flavor?1.33:1) * occasion(profile,product)
}

function customize(g: Game, order: Order, drink: Product): void {
  const a = order.ingredients
  const count = order.party
  const roll = random(g)
  if (a.milk && roll < .16 && freeQty(g, 'oat') >= a.milk) {
    a.oat = a.milk
    delete a.milk
    order.modifier = 'Oat milk'
    order.total += count * .75
  } else if (a.beans && roll < .24 && freeQty(g,'decaf') >= a.beans) {
    a.decaf = a.beans
    delete a.beans
    order.modifier = 'Decaf'
  } else if (a.beans && roll < .35 && freeQty(g,'beans') >= a.beans + 9*count) {
    a.beans += 9*count
    order.modifier = 'Extra shot'
    order.total += count
    order.duration += .7
  } else if (drink.temp === 'iced' && roll < .49) {
    order.modifier = 'Light ice'
  } else if (a.syrup && roll < .6) {
    a.syrup = Math.ceil(a.syrup / 2)
    order.modifier = 'Half sweet'
  } else if (a.milk && drink.temp === 'hot' && roll < .56) {
    order.modifier = 'Extra hot'
  }
}

function addLine(order: Order, product: Product, qty: number): void {
  order.items.push({productId:product.id, name:product.name, price:product.price, qty})
  order.total += product.price * qty
  if (product.temp) {
    merge(order.ingredients, product.ingredients, qty)
    const base = bases.find(b => b.id === product.base)!
    order.duration += (base.minutes + (product.topping ? .35 : 0)) * (1 + (qty-1)*.65)
  } else {
    order.duration += .8 + qty * .4
  }
}

function walkAway(g: Game, name: string, reason: LossReason, cause: string): void {
  recordLoss(g, reason, `${name} ${cause}`)
}

export function arrive(g: Game, tutorial = false): void {
  const visitor=customer(g)
  const {name,previous}=visitor
  const profile = persona(g)
  if (g.orders.length >= 8 || (!tutorial && g.orders.length >= 4 && profile.patience < 20)) {
    walkAway(g, name, 'Long line', 'saw the line and kept walking.')
    return
  }
  const menu = g.products.filter(p => p.enabled && available(g, p) > 0)
  const drinks = menu.filter(p => p.temp)
  const bakes = menu.filter(p => p.category === 'bakery')
  const merch = menu.filter(p => p.category === 'merch')
  const choose = (options: Product[]) => weighted(g, options, p => preference(g,profile,p,previous?.favorite))
  // The opening visitor gives a new café some leeway, but still has a budget.
  const tolerance = Math.max(tutorial?1.16:0,priceTolerance(profile.budget,random(g)))
  const affordable = (p: Product) => p.price / p.suggested <= tolerance
  const options = menu.filter(affordable)
  if (!menu.length) return walkAway(g, name, 'Sold out', 'found the menu sold out.')
  if (!options.length) return walkAway(g, name, 'High prices', 'found the menu too expensive.')

  const partyRoll = random(g)
  const group = tutorial ? 1 : partyRoll < profile.group ? (partyRoll < profile.group*.25 ? 3 : 2) : 1
  // A window display can be the reason for a visit. Decide the purpose
  // before choosing a product so a long drink menu doesn't crowd out
  // people buying a gift, picking up breakfast or returning for a pastry.
  const food=bakes.filter(affordable),gifts=merch.filter(affordable)
  const beverages=drinks.filter(affordable)
  const favorite=options.find(p=>p.id===previous?.favorite)
  function purpose() {
    if(tutorial)return beverages.find(p=>p.id==='latte-hot')??choose(beverages)??choose(food)??choose(gifts)
    if(!food.length&&!gifts.length)return choose(beverages)
    if(favorite&&!favorite.temp&&random(g)<.49)return favorite
    // A shopper looking for breakfast will not buy a shirt in its place.
    // Keep these choices separate even when there is no coffee on offer.
    const gift=gifts.length?profile.shop*(drinks.length?.34:.53)+(gifts.some(p=>p.special)?.024:0):0
    const breakfast=g.time<10*60?1.28:1
    const snack=food.length?profile.pastry*.22*breakfast+(food.some(p=>p.special)?.041:0):0
    const roll=random(g)
    if(roll<gift)return choose(gifts)
    if(roll<gift+snack)return choose(food)
    if(drinks.length)return choose(beverages)
    // Some guests settle for a pastry if they cannot get their drink.
    if(food.length&&roll<gift+.23+profile.pastry*.41)return choose(food)
  }
  const main=purpose()
  if(!main){
    if(drinks.length)return walkAway(g,name,'High prices','decided the drinks were outside their budget.')
    if(g.products.some(p=>p.enabled&&p.temp))return walkAway(g,name,'Sold out','couldn’t get a drink before they sold out.')
    return walkAway(g,name,'No drinks','wanted a drink, but none were on the menu.')
  }
  const party = main.category==='merch' ? 1 : Math.min(group, available(g,main))
  const wantsSeat = main.category !== 'merch' && random(g) < profile.dineIn
  const room = seats(g) - occupied(g) >= party
  if (!tutorial && wantsSeat && !room && random(g) < .58) return walkAway(g, name, 'No seating', 'couldn’t find a seat.')
  const needCups = !!main.temp && freeQty(g, 'cups') < party
  const inAHurry=profile.name==='Commuter'||profile.name==='Office run'||profile.name==='Shift worker'
  if (needCups && (!room||!tutorial&&!wantsSeat&&random(g)<(inAHurry?.93:.54)))
    return walkAway(g, name, 'No cups', 'needed a takeaway cup.')
  const takeaway = !needCups && (!wantsSeat || !room)
  const regular = !!previous
  const quote=regular && main.id === previous.favorite ? 'The usual, please!' :
      regular ? 'Good to see you again!' :
      main.category==='merch' ? pick(g,['This is a gift for a friend.', 'Can you wrap that up for me?', 'I spotted this in your window.']) :
      main.category==='bakery' ? pick(g,['Just something sweet today.', 'I could smell the baking outside.', 'That one looks delicious!']) :
      pick(g,profile.quotes)
  const patience=tutorial ? 60 : cents((profile.patience + (regular ? 3 : 0)) * (.87 + random(g)*.35))
  const order=beginTicket(g,visitor,profile.name,main,party,takeaway,quote,patience)
  if (!tutorial) {
    const cashier = g.staff.some(e => e.role === 'cashier' && onDuty(g,e))
    if (main.temp) {
      customize(g,order,main)
      const pastry = choose(food)
      if (pastry && random(g) < profile.pastry + (cashier ? .1 : 0) + (pastry.special ? .12 : 0)) {
        addLine(order, pastry, Math.min(available(g,pastry), party))
      }
    }
    const souvenir = choose(gifts)
    if (main.category !== 'merch' && souvenir &&
        random(g) < profile.shop + (regular ? .03 : 0) + (cashier ? .025 : 0) + (souvenir.special ? .06 : 0))
      addLine(order, souvenir, 1)
  }
  queueTicket(g,order,main)
}

function beginTicket(g:Game, visitor:ReturnType<typeof customer>, profile:string, main:Product,
  party:number,takeaway:boolean,quote:string,patience:number):Order {
  const {name,portrait,previous}=visitor
  const order: Order = {
    id:'order-' + ++g.sequence, customer:name, persona:profile, portrait,
    quote,
    items:[], total:0, modifier:'', takeaway, party, regular:!!previous, arrivedAt:g.time,
    patience,
    status:'waiting', assigned:null, duration:0, precision:null, startedAt:0, readyAt:0, ingredients:{},
  }
  addLine(order, main, party)
  if (main.temp && takeaway) order.ingredients.cups = party
  return order
}

function queueTicket(g:Game,order:Order,main:Product){
  order.total = cents(order.total)
  if (main.temp) order.duration *= timeFactor(g,drinkStation(main))
  order.duration = cents(order.duration * g.delay)
  g.orders.push(order)
}

// A caller asks for three identical items. Check the same unreserved
// stock and cup pool as walk-ins, then put the order into the ordinary
// queue. Payment is collected only if it is finished and handed over.
export type Pickup='bakery'|'matcha'|'merch'
export function pickupProduct(g:Game,kind:Pickup) {
  if(g.orders.length>=7||kind==='matcha'&&freeQty(g,'cups')<3)return
  const listed=g.products.filter(p=>p.enabled&&p.category===kind&&p.price<=1.35*p.suggested&&available(g,p)>=3)
  return listed.find(p=>p.special)??listed[0]
}
export function bookPickup(g:Game,kind:Pickup) {
  const main=pickupProduct(g,kind)
  if(!main)return false
  const pickup=beginTicket(g,customer(g),'Office run',main,3,true,'I called ahead for the group order.',48)
  queueTicket(g,pickup,main)
  return true
}

export function knownCustomer(name: string, portrait?: number): boolean {
  return people.some(p => p.name === name && (portrait === undefined || p.portrait === portrait))
}
export function knownPersona(name: string): boolean {
  return profiles.some(p => p.name === name)
}
