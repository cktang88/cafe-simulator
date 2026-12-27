import {inLine} from './checkout'
import {outing} from './outing'
import {drinkIntent} from './drinkIntent'
import {caffeinated,foodChoices,forEveryone,requiredChoice} from './foodChoices'
import {recall} from './usual'
import {chooseRound,groupMinutes,portionsFor,upcharge} from './round'
import {icedPreference,seasonalTaste} from './seasons'
import { assignCompanions, departing, facePriority, portraitMemory } from './party'
import { waitingSeats } from './clearing'
import { assignSeats, hasOutlet, sharesSmallTable, wouldShare } from './tables'
import { greeting } from './dialogue'
import { allowsLaptops, defaultHouse, intention, preferenceRoll, respondToNoise } from './house'
import {businessDay,officeHour,streetRate} from './footfall'
import {hourCount,oneHour} from './hourClock'
import { bases, ingredients } from './catalog'
import { comfort, occupied, onDuty, seats } from './business'
import { afternoonDraws, type Draws, cents, clamp, pick, random, recordLoss, weighted, type LossReason } from './common'
import { drinkStation, timeFactor } from './equipment'
import { freeQty, merge } from './inventory'
import { available } from './products'
import { giftDisplay } from './merchandising'
import { distinctRecipes, marketShares, priceTolerance, withinReach } from './market'
import type { Category, Game, Order, Preorder, Product, Visit } from './types'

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

// Start with the original roster so existing saves retain every identity.
// Introduce guests with surname initials as the neighborhood gets busier.
const rosters=[people,...'BCHKPST'.split('').map(initial=>people.map(person=>({
  ...person,name:person.name+' '+initial+'.',
})))]
const known=new Map(rosters.flat().map(p=>[p.name,p]))
// Stable index among people sharing one portrait, including the larger
// rosters unlocked later. This is derived from the existing save's name.
export function neighborhoodIndex(name:string){
  const guest=known.get(name)
  if(!guest)return
  const block=rosters.findIndex(row=>row.includes(guest))
  return block*12+rosters[block].indexOf(guest)%12
}

// A named contact collects a quoted order on behalf of other people.
// Keep these accounts outside the walk-in roster so a hotel's three
// gifts or a class's dairy matchas never become a guest's personal usual.
const groupContacts='Aiko Faye Simone Iman Enzo Hiro Gavin Isaac Lucia Chloe Norman Victor Yara Graham Neha Louis'
  .split(' ').map((name,portrait)=>({name,portrait}))
// Input to the offline 3D portrait studio. Later roster blocks reuse
// these outfits with small dye variations for the same underlying rig.
export function portraitRoster():readonly Readonly<(typeof people)[number]>[]{
  return people.concat(groupContacts)
}

function distinctFaces(rank:number[],choices:typeof people){
  const best=Math.min(...choices.map(p=>rank[p.portrait]))
  return choices.filter(p=>rank[p.portrait]===best)
}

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

// A visitor notices the price of a usual order, not the sum of all
// listed products. Compare each item with the suggested price for its
// actual recipe. Category weights keep a rack of shirts from drowning out
// the coffee board. Saturation limits the effect of a single loss leader.
function board(g:Game){
  const stocked=distinctRecipes(g.products.filter(p=>p.enabled&&available(g,p)>0))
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
  const {menu,stocked}=board(g)
  const selection = .84 + Math.min(menu.length, 12) * .01 +
    Math.min(menu.filter(p => p.special).length, 3) * .035
  const {traffic}=prices(menu.length?menu:stocked)
  const reputation = 1 + (g.reputation - 4) * .22
  const room = .86 + comfort(g) / 350
  const rate=cents(streetRate(g,hour) * weather * selection * reputation * room * traffic * g.demand)
  const h=g.today.featured
  return !h?rate:hour===g.openHour?h.expected+(h.boost??0):rate*(h.scale??1)
}

// Each wave puts part of a half hour's traffic into its first eight minutes
// without increasing the hourly total. The book and the street use the same
// clock, including the gentler rush on opening day.
function arrivalBand(g:Game,time:number) {
  const hour=Math.floor(time/60)
  const start=Math.floor(time/30)*30
  if(!businessDay(g)||!officeHour(hour))return {end:start+30,factor:1}
  const peak=g.campaigns.some(c=>c.id==='office') ? 2.6 : g.day===1 ? 1.3 : 1.95
  return time<start+8 ? {end:start+8,factor:peak} : {end:start+30,factor:(30-8*peak)/22}
}

// The next walk-in's time is already fixed. Count that party once, then
// estimate arrivals after them without drawing from the simulation's RNG.
export function remainingArrivals(g:Game,hour:number) {
  const end=(hour+1)*60
  if(g.phase!=='open'||hour<g.openHour||hour>=g.closeHour||g.nextArrival>=end)return 0
  if(oneHour(g)&&hour===g.openHour)return Math.max(0,hourCount(g)-(g.today.featured!.slot??2)+1)
  const rate=Math.max(.25,forecast(g,hour))
  if(g.nextArrival<hour*60)return rate
  let time=g.nextArrival, count=1
  while(time<end){
    const band=arrivalBand(g,time)
    count+=(band.end-time)*rate*band.factor/60
    time=band.end
  }
  return count
}

export function nextArrival(g: Game, after=g.time): number {
  // Integrate a random headway across rate changes. A lull at 6:58 can't
  // push the first commuter past the next half-hour rush.
  const index=(g.afternoon?.entered??0)+(g.walkIns?.length??0)+(g.approaching?1:0)
  const rng=afternoonDraws(g,'gap '+index)
  let left=.18+.82*(random(rng)+random(rng))
  let time=after
  let lastHour=-1, hourlyRate=0
  while(time<g.closeHour*60){
    const hour=Math.floor(time/60)
    const {end,factor}=arrivalBand(g,time)
    if(hour!==lastHour){
      hourlyRate=Math.max(.25,forecast(g,hour))/60
      lastHour=hour
    }
    const rate=hourlyRate*factor
    const potential=(end-time)*rate
    if(left<=potential)return time+left/rate
    left-=potential
    time=end
  }
  return g.closeHour*60+1
}

function persona(g: Game,rng:Draws): Persona {
  const hour = g.time / 60
  const office = g.campaigns.some(c => c.id === 'office')
  const morning = hour < 10
  const weekend = (g.day - 1) % 7 >= 5
  // People can see a walk-up counter from the street. More trade is
  // from passers-by, fewer visits are planned around a long stay.
  const kiosk=!seats(g)
  const weight=(name:string)=>{
    switch (name) {
      case 'Commuter': return morning && !weekend ? 5 : .45
      case 'Office run': return (office ? (officeHour(hour) ? 4 : 1.7) : 1) * (weekend || hour > 17 ? .2 : 1)
      case 'Family': return weekend || hour >= 14 ? 1.6 : .5
      case 'Cyclist': return g.weather === 'Rain' ? .1 : .7
      case 'Student': return hour >= 11 ? 1.7 : .6
      case 'Shift worker': return hour < 8 || hour >= 17 ? 1.5 : .6
      default: return 1
    }
  }
  return weighted(rng,profiles,p=>weight(p.name)*(kiosk?1-.9*p.dineIn:1))!
}

// The regulars keep their usual odds and short walk-out window. For a
// stranger, prefer a model unseen in the past hour, then the oldest exit.
// Use first names before surname initials when both offer the same variety.
function firstVisit(g:Game,rng:Draws,busy:Set<string>,rank:number[],best:number){
  const recent=best===0&&g.departures?.length?facePriority(g,portraitMemory):rank
  const oldest=Math.min(...recent.filter((_,id)=>rank[id]===best))
  let choices:typeof people=[],priority=Infinity
  for(const block of rosters){
    const available=block.filter(p=>!busy.has(p.name)&&!g.visits[p.name]&&rank[p.portrait]===best)
    const score=Math.min(...available.map(p=>recent[p.portrait]))
    if(score>=priority)continue
    choices=available
    priority=score
    if(score===oldest)break
  }
  if(!choices.length)return

  // Keep a seeded choice that already works. Otherwise use the fractional
  // part of that draw for a uniform tie break without advancing the RNG.
  const draw=random(rng)*choices.length
  const chosen=choices[Math.floor(draw)]
  if(recent[chosen.portrait]===priority)return chosen
  const fresh=choices.filter(p=>recent[p.portrait]===priority)
  return fresh[Math.floor((draw%1)*fresh.length)]
}

function customer(g: Game, at=g.time) {
  const index=(g.afternoon?.entered??0)+(g.walkIns?.length??0)+(g.approaching?1:0)
  const rng=afternoonDraws(g,'roster '+index)
  const busy=new Set([...g.orders,...g.guests].map(o=>o.customer))
  if(g.preorder)busy.add(g.preorder.customer)
  const rank=facePriority(g)
  for(const p of g.walkIns??[])busy.add(p.customer)
  if(g.approaching){
    busy.add(g.approaching)
    const face=known.get(g.approaching)?.portrait
    if(face!==undefined)rank[face]=3
  }
  const best=Math.min(...rank)
  const familiar:typeof people=[], returning:typeof people=[]
  let satisfied=0,seen=0
  for(const name in g.visits){
    const person=known.get(name)
    if(!person)continue
    seen++
    const visit=g.visits[name]
    if(visit.day===g.day||busy.has(name))continue
    familiar.push(person)
    // Occasionally a local is willing to give the café another try.
    if(visit.rating<3&&!(visit.concern&&g.day-visit.day>=2&&preferenceRoll(name,1321+g.day)<.18))continue
    satisfied++
    if(rank[person.portrait]===best)returning.push(person)
  }
  const loyalty=g.campaigns.some(c=>c.id==='loyalty')
  const chance=(loyalty?.56:.28)+Math.min(.12,satisfied*.0004)
  const lookForRegular=satisfied&&random(rng)<chance
  // When the only eligible regular is at a table under another name,
  // let somebody else visit first. Never spend an extra random draw.
  if(seen<known.size&&(!lookForRegular||!returning.length)){
    const visitor=firstVisit(g,rng,busy,rank,best)
    if(visitor)return {...visitor,previous:undefined}
  }
  // A full guest book must not turn repeat business into a uniform draw
  // that ignores poor reviews, disputes, campaigns and time of day.
  const pool=returning.length?returning:distinctFaces(rank,familiar.length?familiar:people.filter(p=>!busy.has(p.name)))
  const office=g.campaigns.some(c=>c.id==='office')
  const officeWeight=office?(officeHour(at/60)?4:1.7):1
  const chosen=weighted(rng,pool,p=>{
    const v=g.visits[p.name]
    if(!v)return 1
    const routine=v.persona==='Visitor'?.15:v.persona==='Commuter'?(g.time<600?1.95:.43):
      v.persona==='Office run'?((g.day-1)%7<5&&g.time<900?1.2:.19)*officeWeight:1
    const visits=g.regulars[p.name]??1
    // Punch cards are most attractive to guests who already come often.
    const regular=1+Math.min(visits-1,7)*.19
    const trust=v.concern?(v.remedy==='remake'?1.09:v.remedy==='credit'?.86:.58):1
    return routine*trust*Math.max(.08,.4+.35*(v.rating-3))*regular*(loyalty?regular:1)
  })!
  return {...chosen,previous:g.visits[chosen.name] as Visit|undefined}
}

// Draw the visitor when they set off. Serving someone, changing a policy or
// taking a phone order can alter the menu they find, not who is at the door.
// Keep older saves playable by allowing the first arrival to have no name.
export function setWalkIn(g:Game, at:number) {
  g.nextArrival=at
  delete g.approaching
  if(at<g.closeHour*60)g.approaching=customer(g,at).name
}

// A committed arrival only fixes the person and their place in the crowd.
// Taste, budget, seats, menu and the decision to stay wait for the door.
export function followWalkIn(g:Game,at:number,after:number){
  const {name:customerName,portrait}=customer(g,at)
  g.walkIns!.push({after,customer:customerName,portrait})
}
export function walkInName(name:unknown): name is string {
  return typeof name==='string' && known.has(name)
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
  const coldChance = icedPreference[g.weather]
  const seasonal = !product.temp ? 1 : product.temp === 'iced' ? coldChance : 1 - coldChance
  const cool=g.weather==='Cold'||g.weather==='Rain'
  const warm=g.weather==='Heat'||g.weather==='Sunny'
  const flavor=(cool&&['cinnamon','chocolate','hazelnut'].includes(product.flavor))||
    (warm&&['berry','rose','citrus'].includes(product.flavor))
  return price * popular * preference * familiar * seasonal * (flavor?1.33:1) * occasion(profile,product) *
    (product.rotation ? seasonalTaste(g.day,product) : 1)
}

function customize(g:Game,order:Order,drink:Product,needsCaffeine:boolean,rng:Draws):string {
  const a=drink.ingredients,roll=random(rng)
  const left=(id:string)=>freeQty(g,id)-(order.ingredients[id]??0)
  if(a.milk&&!a.cream&&roll<.16&&left('oat')>=a.milk)return 'Oat milk'
  if(a.beans&&!needsCaffeine&&!caffeinated(drink)&&roll<.24&&left('decaf')>=a.beans)return 'Decaf'
  if(a.beans&&roll<.35&&left('beans')>=9)return 'Extra shot'
  if(drink.temp==='iced'&&roll<.49)return 'Light ice'
  if(a.syrup&&roll<.6)return 'Half sweet'
  if(a.milk&&drink.temp==='hot'&&roll<.56)return 'Extra hot'
  return ''
}

function request(order:Order,product:Product,modifier:string,personal=false){
  if(!modifier)return
  const first=order.items[0]
  // A new "mine decaf" at the till doesn't change the other two
  // espressos. Break the batch without reserving or billing twice.
  if(personal&&first.qty>1){
    order.items.splice(1,0,{...first,qty:first.qty-1})
    first.qty=1
  }
  const qty=first.qty
  order.modifier=modifier
  // A new request changes only the cups on the lead's line. Preserve
  // milk, coffee and packaging already reserved for everyone else.
  merge(order.ingredients,product.ingredients,-qty)
  for(const id in order.ingredients)if(!order.ingredients[id])delete order.ingredients[id]
  merge(order.ingredients,portionsFor(product,modifier,qty))
  order.total+=upcharge(modifier)*qty
  if(modifier==='Extra shot')order.duration+=.7
}

// A returning customer's substitution must be checked before counting
// portions. For example, an oat latte needs no remaining dairy milk.
export function returningChoice(p:Product,v:Visit):string|null{
  const a=p.ingredients
  if(!p.temp||!v.base)return ''
  if(v.oat&&a.milk&&v.decaf&&a.beans)return null
  if(v.decaf&&p.id!==v.favorite&&(a.cold||a.matcha||a.chai||a.tea&&p.base!=='herbal-tea'))return null
  if(v.decaf&&a.beans)return 'Decaf'
  if(v.oat&&a.milk)return 'Oat milk'
  if(v.modifier==='Light ice'&&p.temp==='iced')return 'Light ice'
  if(v.modifier==='Extra hot'&&p.temp==='hot'&&a.milk)return 'Extra hot'
  if(v.modifier==='Extra shot'&&a.beans)return 'Extra shot'
  if(v.modifier==='Half sweet'&&a.syrup)return 'Half sweet'
  return ''
}

function servings(g:Game,p:Product,modifier:string|null){
  if(modifier===null)return 0
  if(!modifier||modifier==='Light ice'||modifier==='Extra hot')return available(g,p)
  const a=portionsFor(p,modifier)
  return Math.min(...Object.entries(a).map(([id,qty])=>Math.floor(freeQty(g,id)/qty+1e-7)))
}

function usualProblem(g:Game,v:Visit,affordable:(p:Product)=>boolean){
  const p=g.products.find(p=>p.id===v.favorite)
  if(!p?.enabled)return 'My usual is off the menu.'
  if(!affordable(p))return 'My usual is over budget today.'
  if(v.oat&&freeQty(g,'oat')<(p.ingredients.oat||p.ingredients.milk||0))return 'No oat milk today?'
  if(v.decaf&&freeQty(g,'decaf')<(p.ingredients.decaf||p.ingredients.beans||0))return 'No decaf today?'
  return 'My usual sold out already?'
}

function addLine(order: Order, product: Product, qty: number, modifier=''): void {
  order.items.push({productId:product.id, name:product.name, price:product.price, qty,...(modifier?{modifier}:{})})
  order.total += (product.price+upcharge(modifier)) * qty
  if (product.temp) {
    merge(order.ingredients, portionsFor(product,modifier,qty))
    const base = bases.find(b => b.id === product.base)!
    order.duration += (base.minutes + (product.topping ? .35 : 0)) * (1 + (qty-1)*.65)
  } else {
    order.duration += .8 + qty * .4
  }
}

function missedStock(g:Game,id:string){
  const misses=g.today.stockMisses??={}
  misses[id]=(misses[id]??0)+1
}

// The guest never placed a ticket. Record a bottleneck only where one
// pack would actually restore an affordable option. Prefer a usual order
// and use the same preferences as the menu without another random draw.
function missedDrink(g:Game,profile:Persona,previous:Visit|undefined,choice:(p:Product)=>string|null,wants:(p:Product)=>boolean){
  const needsCup=g.house?.service==='takeaway'||!seats(g)
  if(needsCup&&!freeQty(g,'cups'))return
  let best=0,item=''
  for(const p of g.products){
    if(!p.enabled||!p.temp||!wants(p))continue
    const modifier=choice(p)
    if(modifier===null)continue
    const recipe=portionsFor(p,modifier)
    const missing=Object.entries(recipe).filter(([id,qty])=>freeQty(g,id)<qty)
    if(missing.length!==1)continue
    const [id,qty]=missing[0]
    if(freeQty(g,id)+ingredients.find(i=>i.id===id)!.pack<qty)continue
    const score=preference(g,profile,p,previous?.favorite)
    if(score>best){best=score;item=id}
  }
  if(item)missedStock(g,item)
}

function walkAway(g: Game, name: string, reason: LossReason, cause: string): void {
  const h=g.today.featured
  if(h&&oneHour(g)&&(reason==='Sold out'||reason==='High prices'||reason==='No drinks')&&
    !g.products.some(p=>p.enabled&&p.temp&&withinReach(p)&&available(g,p)>0)){
    h.unavailable=(h.unavailable??0)+1
  }
  departing(g,known.get(name)!)
  recordLoss(g, reason, `${name} ${cause}`)
}

// Final seating leaves time to order, collect and have a short break.
// Existing tables keep their original stay. The front door still takes
// takeaway orders, pastries and retail through the posted closing time.
export function lastSeating(g:Game){return g.closeHour*60-15}

export function arrive(g: Game, tutorial = false): void {
  const onWay=g.approaching&&known.get(g.approaching)
  delete g.approaching
  const visitor=onWay ? {...onWay,previous:g.visits[onWay.name]} : customer(g)
  const rng=afternoonDraws(g,'guest '+(g.afternoon?.entered??0))
  if(g.afternoon)g.afternoon.entered++
  const {name,previous:last}=visitor
  const previous=last?recall(last):undefined
  const trip=previous&&last?outing(g,name,last,previous):undefined
  const profile=profiles.find(p=>p.name===(trip?.role??previous?.persona))??persona(g,rng)
  const queue=g.orders.filter(inLine).length
  // An extra person on the register makes the visible queue less
  // daunting. A lone cashier is still handling all of the preparation.
  const cashier=g.staff.some(e=>e.role==='cashier'&&onDuty(g,e))
  const staffed=cashier&&g.staff.filter(e=>onDuty(g,e)).length>1
  if (g.orders.length >= 8 || (!tutorial && queue >= (staffed?6:4) && profile.patience < 20)) {
    walkAway(g, name, 'Long line', 'saw the line and kept walking.')
    return
  }
  // The opening lesson always uses a guest who can order the first
  // listed recipe. Normal visits honor individual ingredient choices.
  const diet=tutorial?undefined:foodChoices(name,previous)
  const choice=(p:Product)=>{
    const required=diet?requiredChoice(p,diet):''
    if(required!=='')return required
    const usual=previous?returningChoice(p,previous):''
    return trip?trip.request(p,usual):usual
  }
  // This visitor's reason for stopping and spending limit are independent
  // of stock. Selling out of coffee won't turn the whole line into tea drinkers.
  const tolerance=Math.max(tutorial?1.16:0,priceTolerance(profile.budget,random(rng)))
  const intent=drinkIntent(g,name,profile.name,tolerance)
  const limit=tutorial?Infinity:intent.drink
  const affordable=(p:Product)=>{
    if(p.price/p.suggested>tolerance)return false
    if(tutorial)return true
    if(!p.temp)return p.price<=(p.category==='merch'?intent.gift:intent.meal)
    return cents(p.price+upcharge(choice(p)??''))<=limit
  }
  const interest=(p:Product)=>tutorial||!p.temp||p.id===previous?.favorite?1:
    p.id===last?.favorite&&last.rating>=4?.8:intent.interest(p)
  const wants=(p:Product)=>affordable(p)&&interest(p)>0
  const quantity=(p:Product)=>servings(g,p,choice(p))
  const menu=distinctRecipes(g.products.filter(p=>p.enabled&&quantity(p)>0),previous?.favorite)
  const drinks = menu.filter(p => p.temp)
  const bakes = menu.filter(p => p.category === 'bakery')
  const merch = menu.filter(p => p.category === 'merch')
  const favorite=menu.find(p=>p.id===previous?.favorite&&affordable(p))
  const changing=previous&&!favorite?usualProblem(g,previous,affordable):''
  const leave=(reason:LossReason,cause:string)=>{
    if(reason==='Sold out')missedDrink(g,profile,previous,choice,wants)
    walkAway(g,name,reason,changing?'left. “'+changing+'”':cause)
  }
  const unsuitable=()=>leave('No drinks',diet?.skipNuts?'needed a choice without nuts.':diet?.skipDairy?
    'needed a choice without dairy.':diet?.decaf?'couldn’t find a suitable decaf.':'couldn’t get an oat drink.')
  if(!menu.length){
    if(g.products.some(p=>p.enabled&&choice(p)===null&&available(g,p)>0))return unsuitable()
    const wanted=g.products.filter(p=>p.enabled&&p.temp&&interest(p)>0&&choice(p)!==null)
    if(!wanted.length&&g.products.some(p=>p.enabled&&p.temp))return leave('No drinks',intent.reason)
    if(wanted.length&&!wanted.some(affordable))return leave('High prices','found the menu too expensive.')
    return leave('Sold out','found the menu sold out.')
  }
  if(!menu.some(affordable))return leave('High prices','found the menu too expensive.')

  const partyRoll = random(rng)
  const group = tutorial ? 1 : partyRoll < profile.group ? (partyRoll < profile.group*.25 ? 3 : 2) : 1
  // A window display can be the reason for a visit. Decide the purpose
  // before choosing a product so a long drink menu doesn't crowd out
  // people buying a gift, picking up breakfast or returning for a pastry.
  const food=bakes.filter(affordable),gifts=merch.filter(affordable)
  const beverages=drinks.filter(wants)
  const seasonal=trip?.switchTemp&&previous?.temp?
    beverages.find(p=>p.base===previous.base&&p.temp!==previous.temp&&p.milk===favorite?.milk&&
      p.decaf===favorite?.decaf&&p.flavor===favorite?.flavor&&p.topping===favorite?.topping):undefined
  const rack=giftDisplay(g,gifts)
  const choose = (options: Product[]) => weighted(rng,options,p=>
    preference(g,profile,p,previous?.favorite)*(p.category==='merch'?rack.attention(p):interest(p)))
  function purpose() {
    if(tutorial)return beverages.find(p=>p.id==='latte-hot')??choose(beverages)??choose(food)??choose(gifts)
    if(seasonal)return seasonal
    if(favorite&&random(rng)<(favorite.temp?(trip?.switched?.48:.71):favorite.category==='bakery'?.52:.16))return favorite
    if(!food.length&&!gifts.length)return choose(beverages)
    // A shopper looking for breakfast will not buy a shirt in its place.
    // Keep these choices separate even when there is no coffee on offer.
    const gift=rack.interest*(profile.shop*(drinks.length?.34:.53)+(gifts.some(p=>p.special)?.024:0))
    const breakfast=g.time<10*60?1.28:1
    const snack=food.length?profile.pastry*.22*breakfast+(food.some(p=>p.special)?.041:0):0
    const roll=random(rng)
    if(roll<gift)return choose(gifts)
    if(roll<gift+snack)return choose(food)
    if(drinks.length)return choose(beverages)
    // Some guests settle for a pastry if they cannot get their drink.
    if(food.length&&roll<gift+.23+profile.pastry*.41)return choose(food)
  }
  const firstChoice=purpose()
  if(!firstChoice){
    if(drinks.some(p=>interest(p)>0))return leave('High prices','decided the drink was outside their budget.')
    const offered=g.products.filter(p=>p.enabled&&p.temp)
    if(!offered.length)return leave('No drinks','wanted a drink, but none were on the menu.')
    if(offered.some(p=>wants(p)&&choice(p)!==null))return leave('Sold out','found their drink sold out.')
    if(offered.some(p=>interest(p)>0&&choice(p)===null&&available(g,p)>0))return unsuitable()
    if(!drinks.length)return leave('Sold out','couldn’t get a drink before they sold out.')
    return leave('No drinks',intent.reason)
  }
  const count=trip?.party??(previous?.favorite===firstChoice.id?previous.party??group:group)
  // The lead has picked a breakfast or drinks. Keep the whole party
  // together if someone can't eat the pastry that caught their eye.
  const shared=count>1?food.filter(forEveryone(name,count,previous)):food
  const main=firstChoice.category==='bakery'&&!shared.includes(firstChoice)?
    choose(shared.filter(p=>quantity(p)>=count)):firstChoice
  if(!main)return leave('Bakery selection','couldn’t find a pastry the whole group could eat.')
  const familiar=previous?.favorite===main.id
  const modifier=choice(main)!
  // One person can have the last matcha while their friend takes a latte.
  // Check every drink before booking any adjacent chairs.
  const round=main.temp&&count>1?chooseRound(g,name,profile.name,{product:main,modifier},count,
    distinctRecipes(g.products.filter(p=>p.enabled&&p.temp&&p.price/p.suggested<=tolerance),previous?.favorite),
    p=>preference(g,profile,p),trip?.switched?undefined:previous,limit):undefined
  // Decide who is here before checking how many cups can be made. A
  // group can switch drinks but never shrink to fit remaining stock.
  if(round&&!round.length||main.category==='bakery'&&quantity(main)<count){
    return leave('Sold out','couldn’t get enough for everyone.')
  }
  const party=main.category==='merch'?1:count
  const wantsSeat=main.category!=='merch'&&(trip?.seat??(familiar&&previous.takeaway!==undefined?
    previous.wantsSeat??!previous.takeaway:random(rng)<profile.dineIn))
  const rule=g.house??defaultHouse
  const inAHurry=profile.name==='Commuter'||profile.name==='Office run'||profile.name==='Shift worker'
  let seat=wantsSeat
  let context=''
  let action=intention(g,name,profile.name,party)
  const minutes=g.closeHour*60-g.time
  const tablesClosed=g.time>=lastSeating(g)
  const places=(room=g)=>assignSeats(room,party,action,'ordinary',sharesSmallTable(name,action))
  let chairs:string[]=[]
  if(main.category!=='merch'){
    if(tablesClosed&&rule.service==='here')return walkAway(g,name,'No seating','arrived after the last seating.')
    if(rule.service==='both'&&seat){
      // The kiosk is visible from outside. A quick break can move to
      // the sidewalk. Work sessions and friends looking to sit may pass.
      const kiosk=!seats(g)
      const shortVisit=minutes<(action==='laptop'?45:action==='read'?32:party>1?24:15)
      if(tablesClosed||kiosk||shortVisit){
        const firm=action==='laptop'?.68:action==='read'?.42:party>1?.28:.1
        const stays=preferenceRoll(name,6021+g.day)
        if(tablesClosed||kiosk){
          if(!tutorial&&stays<firm)return walkAway(g,name,'No seating',tablesClosed?
            'needed a table after the last seating.':'was looking for somewhere to sit.')
          context=tablesClosed?'Closing soon? To go is fine.':'I’ll take it with me, then.'
          seat=false
        }else if(stays<firm){
          action='break'
          context='I’ll just stay a few minutes before you close.'
        }else{
          seat=false
          context='No time to settle in. Could I get it to go?'
        }
      }
    }else if(rule.service==='here'&&action==='laptop'&&minutes<45){
      action='break'
      context='I’ll keep my laptop packed. Just a quick break today.'
    }
    if(rule.service==='takeaway'&&seat){
      if(!tutorial&&random(rng)<(action==='laptop'?.89:party>1?.64:.46))
        return walkAway(g,name,'To go only',party>1?'wanted a table for the group.':'wanted to stay for a while.')
      context='Oh, just to go? I can take it with me.'
      seat=false
    }
    if(rule.service==='here'){
      if(!wantsSeat&&!tutorial&&random(rng)<(inAHurry?.94:.55))
        return walkAway(g,name,'Dine-in only','needed an order to go.')
      if(!wantsSeat)context='I guess I can stay for a few minutes.'
      seat=true
    }
    if(seat&&action==='laptop'&&!allowsLaptops(g)){
      if(!tutorial&&random(rng)<.68)return walkAway(g,name,'Laptop policy','needed a table to work at.')
      if(rule.service!=='here'&&freeQty(g,'cups')>=party){
        seat=false
        context='I’ll set up my laptop at home, then. To go, please.'
      }else{
        action='read'
        context='I can do some reading instead.'
      }
    }
    if(seat){
      if(action==='call'&&rule.calls==='outside')action='phone'
      chairs=places()
    }
    if(seat&&!chairs.length){
      const dirty=waitingSeats(g)
      const freeSeats=seats(g)-occupied(g)-dirty
      // Keep sharing rules and group size in this check. Clearing an
      // unrelated stool will never open up a table for three.
      const waiting=dirty>0&&places({...g,clearing:undefined}).length>0
      if(rule.service==='here'||!tutorial&&random(rng)<.58)
        return walkAway(g,name,'No seating',waiting?'decided not to wait for a table to be cleared.':
          freeSeats<party?'couldn’t find a seat.':
          party>1?'couldn’t sit together.':'wanted an empty table.')
      seat=false
      context=waiting?'Oh, they just left? To go is fine.':'No tables? I’ll take it to go.'
    }
  }
  if(main.temp&&!seat&&freeQty(g,'cups')<party){
    if(action==='laptop'&&!allowsLaptops(g))action='read'
    if(action==='call'&&rule.calls==='outside')action='phone'
    chairs=places()
    if(tablesClosed||!chairs.length||rule.service==='takeaway'||!tutorial&&random(rng)<(inAHurry?.93:.54)){
      missedStock(g,'cups')
      return walkAway(g,name,'No cups','needed a takeaway cup.')
    }
    seat=true
    context='A real cup is fine. I’ll stay.'
  }
  if(action==='laptop'&&!allowsLaptops(g))action='read'
  if(action==='call'&&rule.calls==='outside')action='phone'
  const takeaway=!seat
  const regular = !!previous
  const changedRound=familiar&&previous.party===party&&round&&(previous.round?
    round.some(({product,modifier,qty},i)=>
      qty!==previous.round!.filter(c=>c.favorite===product.id&&c.modifier===modifier).length+(i===0?1:0)):
    round.length>1)
  const quote=changing?changing+' I’ll try the '+main.name+'.':
      context?context:
      seasonal&&main===seasonal?(main.temp==='iced'?'Could you make mine iced today?':'The hot version sounds better today.'):
      familiar&&previous.party!==undefined&&party!==previous.party?
        party===1?'Just me today.':profile.name==='Office run'?'The team wants some too.':
        party<previous.party?'We’re one short today.':'I’ve got company today.':
      familiar&&previous.takeaway!==undefined&&previous.takeaway!==takeaway?
        (takeaway?'I’ll get it to go this time.':'I can stay for a bit today.'):
      familiar&&modifier!==previous.modifier?(modifier?'Could I get that '+modifier.toLowerCase()+' today?':'Just as it comes today, please.'):
      changedRound?'My usual for me. We’ll change the other drinks today.':
      familiar&&trip?.switched?(profile.name==='Commuter'?'I’m on my way to work.':profile.name==='Office run'?
        'Picking up for the team today.':profile.name==='Family'?'We’re all out together today.':
        takeaway?'I’m out running errands this time.':'I’ve got a little time to myself today.'):
      familiar&&last?.habit&&last.favorite!==main.id?'Glad you’ve got the '+main.name+' again.':
      familiar&&last?.habit?'Back to my regular order today.':
      familiar&&modifier===previous.modifier?'The usual, please!':
      regular?pick(rng,['Good to see you again!','I’ll try something different today.','Back for another visit!']):
      main.category==='merch' ? pick(rng,['This is a gift for a friend.', 'Could you leave the price off the gift?',
        !rack.visible.has(main)?'Do you have one in the back?':main.spotlight?'Your featured design caught my eye.':'I saw this on your display.']) :
      main.base==='bagel' ? pick(rng,['One bagel, please.', 'Those bagels look fresh.', 'Can I get one from that tray?']) :
      main.base==='bread' ? pick(rng,['One of those little loaves, please.', 'I could smell the bread from outside.', 'I like a good dark crust.']) :
      main.category==='bakery' ? pick(rng,['Just something sweet today.', 'I could smell the baking outside.', 'That one looks delicious!']) :
      pick(rng,profile.quotes)
  const patience=tutorial ? 60 : cents((profile.patience + (regular ? 3 : 0)) * (.87 + random(rng)*.35))
  const order=beginTicket(g,visitor,profile.name,main,party,takeaway,quote,patience,round?.[0].qty)
  if(changing||changedRound&&!trip?.switched)order.substitute=true
  if(round)for(const line of round.slice(1))addLine(order,line.product,line.qty,line.modifier)
  order.wantsSeat=wantsSeat
  if(!takeaway){
    order.activity=action
    order.chairs=chairs
    assignCompanions(g,order)
    order.tableLimit=rule.tables
    if(!context&&!regular&&wouldShare(g,chairs)){
      context='I don’t mind sharing a table.'
      order.quote=context
    }
  }else if(preferenceRoll(name,g.day*43)<.45)order.activity='phone'
  if(!regular&&!context&&main.temp){
    if(!seat&&profile.name==='Freelancer')order.quote='A quick stop before my next meeting.'
    else if(action==='laptop'&&seat)order.quote=rule.tables?'I should be able to finish before my table time is up.':
      hasOutlet(g.decor,order)?'Could I work near an outlet?':'I’ll use my laptop until the battery runs out.'
    else if(!seat&&profile.name==='Visitor'&&party>1)order.quote='We’re taking these on our walk.'
    else if(seat&&inAHurry)order.quote='I’ve got a few minutes before I have to go.'
    else if(!tutorial&&main.rotation){
      // Mention the chalkboard occasionally. A request, concern or other
      // specific greeting still takes precedence when the ticket is read.
      const notice=preferenceRoll(name,748+g.day)
      if(notice<.16)order.quote='I saw the '+main.name+' on the board outside.'
      else if(notice<.26&&main.flavor==='berry')order.quote='I love berries in a drink. I’ll try your special.'
      else if(notice<.32&&main.temp==='iced'&&g.weather==='Heat')order.quote='After that walk in the sun, the iced special sounds perfect.'
      else if(notice<.32&&main.temp==='hot'&&g.weather==='Cold')order.quote='I need something warm. Can I try the special?'
    }
  }
  if(!tutorial&&main.temp){
    const picked=previous?.base||modifier?modifier:customize(g,order,main,intent.aim==='Caffeine',rng)
    // Keep this round distinct if a companion has already requested
    // this exact variation. Remembered drinks were grouped earlier.
    const duplicate=order.items.slice(1).some(i=>i.productId===main.id&&i.modifier===picked)
    const personal=picked!==modifier&&!duplicate&&cents(main.price+upcharge(picked))<=limit
    request(order,main,personal?picked:modifier,personal)
    const pastry = choose(shared)
    // Keep the same draw for a table that passes on all the extras.
    const addPastry=food.length?random(rng):1
    if (pastry && addPastry < profile.pastry + (cashier ? .1 : 0) + (pastry.special ? .12 : 0)) {
      const share=party>1&&!takeaway&&preferenceRoll(name,g.day+330)<(profile.name==='Family'?.55:.39)
      const affordable=Math.floor((party*intent.meal-order.total+1e-7)/pastry.price)
      const count=Math.min(affordable,available(g,pastry),share?1:party)
      if(count>0)addLine(order,pastry,count)
    }
  }
  // Save what the party can still afford before any separate retail
  // purchase. Buying a mug does not come out of the meal allowance.
  if(!takeaway&&main.temp)order.mealLeft=Math.max(0,cents(party*intent.meal-order.total))
  if (!tutorial) {
    const souvenir = choose(gifts)
    if (main.category !== 'merch' && souvenir &&
        random(rng) < rack.attention(souvenir)*(profile.shop + (regular ? .03 : 0) + (cashier ? .025 : 0) + (souvenir.special ? .06 : 0)))
      addLine(order, souvenir, 1)
  }
  if(!tutorial&&!context)order.quote=greeting(g,order)
  queueTicket(g,order,main)
}

function beginTicket(g:Game, visitor:ReturnType<typeof customer>, profile:string, main:Product,
  party:number,takeaway:boolean,quote:string,patience:number,lead=party):Order {
  const {name,portrait,previous}=visitor
  const order: Order = {
    id:'order-' + ++g.sequence, customer:name, persona:profile, portrait,
    quote,
    items:[], total:0, modifier:'', takeaway, party, regular:!!previous, arrivedAt:g.time,
    patience,
    status:'waiting', assigned:null, duration:0, precision:null, startedAt:0, readyAt:0, ingredients:{},
  }
  addLine(order, main, lead)
  if (main.temp && takeaway) order.ingredients.cups = party
  return order
}

function timeTicket(g:Game,order:Order,main:Product){
  order.total = cents(order.total)
  if(order.items[0].qty<order.party){
    order.duration=groupMinutes(g,order)
    return
  }
  if (main.temp) order.duration *= timeFactor(g,drinkStation(main))
  order.duration = cents(order.duration * g.delay)
}

function queueTicket(g:Game,order:Order,main:Product){
  timeTicket(g,order,main)
  g.orders.push(order)
  respondToNoise(g)
}

// Preview the exact batch the regular will collect. The lightweight copy
// keeps the quoted ticket ID out of the game's sequence until doors open.
export function preorderTicket(g:Game,plan:Preorder,product:Product) {
  const person=known.get(plan.customer)
  const previous=g.visits[plan.customer]
  if(!person||!previous?.persona)return
  const main={...product,name:plan.name,price:plan.price}
  const quote=g.day===plan.until?'Last round for the team. They’ve been asking about your café.':
    g.day===plan.until-1?'Back for the morning meeting. Same three again, please.':
    'Morning! I’m picking up the three drinks we booked for the team.'
  const order=beginTicket({...g},{...person,previous},previous.persona,main,3,true,quote,36)
  request(order,main,plan.modifier)
  order.preorder=true
  timeTicket(g,order,main)
  return order
}

// A caller asks for three identical items. Check the same unreserved
// stock and cup pool as walk-ins, then put the order into the ordinary
// queue. Payment is collected only if it is finished and handed over.
export type Pickup='bakery'|'matcha'|'merch'
export function pickupProduct(g:Game,kind:Pickup) {
  if(g.house?.service==='here'&&kind!=='merch')return
  if(g.orders.length>=7||kind==='matcha'&&freeQty(g,'cups')<3)return
  const listed=g.products.filter(p=>p.enabled&&p.category===kind&&p.price<=1.35*p.suggested&&available(g,p)>=3)
  return listed.find(p=>p.special)??listed[0]
}
export function bookPickup(g:Game,kind:Pickup,pickupAt?:number) {
  const main=pickupProduct(g,kind)
  if(!main)return false
  const quote={
    bakery:main.base==='bagel'?'I’m picking up three bagels for the team.':
      main.base==='bread'?'I called ahead for three loaves.':'I called ahead for the pastries for our client meeting.',
    matcha:'The three matchas for our yoga group, please.',
    merch:'I’m picking up the hotel’s welcome gifts.',
  }[kind]
  return bookGroup(g,main,kind==='matcha'?'Visitor':'Office run',quote,pickupAt)
}

export function bookGroup(g:Game,main:Product,persona:'Visitor'|'Office run',quote:string,pickupAt?:number){
  if(g.house?.service==='here'&&main.category!=='merch'||g.orders.length>=7||
    !main.enabled||!g.products.includes(main)||available(g,main)<3||main.temp&&freeQty(g,'cups')<3)return false
  const onWay=g.approaching?known.get(g.approaching)?.portrait:undefined
  const free=distinctFaces(facePriority(g),groupContacts.filter(p=>p.portrait!==onWay&&!g.orders.some(o=>o.customer===p.name)))
  const fresh=free.filter(p=>g.visits[p.name]?.day!==g.day)
  const contact=pick(g,fresh.length?fresh:free)
  const visitor={...contact,previous:g.visits[contact.name]}
  const pickup=beginTicket(g,visitor,persona,main,3,true,quote,48)
  if(pickupAt!==undefined)pickup.pickupAt=pickupAt
  queueTicket(g,pickup,main)
  return true
}

export function customerPortrait(name:string):number|undefined{
  return known.get(name)?.portrait??groupContacts.find(p=>p.name===name)?.portrait
}
export function knownCustomer(name: string, portrait?: number): boolean {
  const person=known.get(name)??groupContacts.find(p=>p.name===name)
  return !!person&&(portrait===undefined||person.portrait===portrait)
}
export function knownPersona(name: string): boolean {
  return profiles.some(p => p.name === name)
}
