import {rememberUsual} from './usual'
import {packedGift,releasePrints,returnGifts} from './merchRuns'
import {previousPrint} from './merchPrint'
import {onTheWay,prepAt} from './phone'
import {matchesOwner,focusSample,acknowledged,atRegister,callAgain,repeatAt,charge,checkOut,terminalAt,tillStep,missesCall,handedOff,collectAt,waitPressure} from './checkout'
import {barBatch,barBlocker,barPlan,stockIssue,takeLine} from './barFlow'
import {portionsFor,recordRound,upcharge} from './round'
import {scheduled,shiftStart,shiftEnd} from './callOut'
import {payLate} from './payroll'
import {steadyHours} from './relief'
import { ownerMinutes } from './tasting'
import { handoffLesson, practicing, trained, workStation } from './coaching'
import { meet, remembers } from './familiar'
import { departing } from './party'
import { focusSpot } from './tables'
import { character, satisfaction } from './dialogue'
import { amountDue, complaint, cupProblem, quickConcern, taste } from './cupCheck'
import { crewCheck, makeRight } from './remake'
import { atmosphere, respondToNoise, seatUntil, seatingTime } from './house'
import { comfort, onDuty } from './business'
import { afternoonDraws, type Draws, adjustReputation, cents, clamp, log, money, pick, random, recordLoss } from './common'
import { drinkStation, useEquipment } from './equipment'
import { consume, ingredientCost } from './inventory'
import { settlePickup } from './preorder'
import type { Employee, Game, Gift, Order, Result } from './types'

export function orderBlocker(g: Game, order: Order): Result {
  if(order.pickupAt!==undefined&&order.status==='waiting')return 'This pickup is scheduled for the bar.'
  if(order.checkoutAt!==undefined)return 'This guest is already checking out.'
  if (!atRegister(order)) return order.status==='waiting'?'Paid. Prep starts as soon as there’s room.':'Already in progress.'
  if (barBlocker(g,order)) return 'Three tickets in prep. Finish one to start another.'
  return stockIssue(g, order)
}

function staffMinutes(g: Game, order: Order, employee: Employee, at = g.time): number {
  const drink = Object.keys(order.ingredients).length > 0
  const role = employee.role === 'barista' && drink ? .7 :
    employee.role === 'cashier' && !drink ? .6 : employee.role === 'all-rounder' ? .88 : 1
  const fatigue = 1 + Math.max(0, (at-shiftStart(g,employee))/60 - steadyHours(g,employee)) * .05
  // Ring up the order, package the goods, call the name and reset the
  // station. A cashier speeds up the till, a barista speeds up the drinks.
  const handling=.84+(order.takeaway ? .36 : .14)+.2*(order.party-1)+.16*(order.items.length-1)
  const checkout=employee.role==='cashier' ? .52 : employee.role==='all-rounder' ? .83 : 1
  const prep=order.duration*role*(1.94-employee.speed*.011)
  // Familiar handoffs take a little less till time. Read a changed
  // order back aloud, particularly after a previous concern.
  const recognition=remembers(g,order,employee)
  const readback=recognition==='usual'?-.18:recognition?.14:0
  const station=employee.practice&&workStation(g,order)
  const making=station&&trained(employee,station)?prep*.88:prep
  const paid=order.till||order.paid!==undefined
  const till=paid?.24+.1*(order.items.length-1):trained(employee,'counter')?handling*checkout*.76:handling*checkout
  const rehearsal=practicing(g,order,employee)?.55:0
  return cents((making+till+(paid?0:readback)+rehearsal)*fatigue)
}

function start(g: Game, order: Order, employee?: Employee): void {
  // An employee taking over from the register needn't repeat a readback.
  const quote=employee?staffMinutes(g,order,employee):undefined
  if(order.pickupAt===undefined)charge(g,order,!employee)
  consume(g, order.ingredients)
  for (const item of order.items) {
    const product = g.products.find(p => p.id === item.productId)!
    if (product.temp) useEquipment(g, drinkStation(product), item.qty)
    else product.stock -= item.qty
  }
  delete order.passed
  delete order.batchAt
  delete order.ownerPrep
  order.status = 'making'
  order.assigned = employee?.id ?? 'player'
  const minutes=quote??ownerMinutes(g,order)
  Object.assign(order,barPlan(g,order,order.assigned,minutes))
  order.startedAt = g.time
  order.readyAt = g.time + order.duration
  respondToNoise(g)
}

export function startOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order) return 'This ticket is no longer open.'
  const error = orderBlocker(g, order)
  if (error) return error
  order.ownerPrep=true
  checkOut(g,[order])
  if(order.paid!==undefined)start(g,order)
  return null
}

function pullPaid(g:Game){
  for(const o of g.orders){
    if(o.status!=='waiting'||o.batchAt!==undefined||stockIssue(g,o))continue
    if(o.pickupAt!==undefined?g.time<prepAt(o):o.paid===undefined)continue
    if((o.till||o.pickupAt!==undefined)&&g.staff.some(e=>onDuty(g,e)&&!leavingEarly(g,e)))continue
    if(barBlocker(g,o))break
    start(g,o)
  }
}

// Take just this guest's payment, even if every active station is busy.
// Replaying the owner's choices must leave other tickets for the crew.
export function ringUp(g:Game,order:Order,personal:boolean):Result{
  if(!atRegister(order)||order.passed)return 'This guest is already being helped.'
  const unavailable=stockIssue(g,order)
  if(unavailable)return unavailable
  if(personal||matchesOwner(g,order))order.ownerPrep=true
  checkOut(g,[order])
  workLine(g)
  pullPaid(g)
  return null
}

// One register action per line. The paid rail may be longer than the
// three tickets in active prep. Already paid tickets keep their priority.
export function takeOrders(g:Game,id:string):Result{
  const first=g.orders.find(q=>q.id===id)
  if(!first)return 'This ticket is no longer open.'
  const line=takeLine(g,first)
  if(!line.length)return stockIssue(g,first)??'Already checked out.'
  // The owner is at the register. Give the team first refusal on
  // paid tickets, except for the owner's chosen specials or requests.
  for(const q of line)if(matchesOwner(g,q))q.ownerPrep=true
  checkOut(g,line)
  workLine(g)
  pullPaid(g)
  return null
}

export function startBatch(g:Game,id:string):Result{
  const first=g.orders.find(q=>q.id===id)
  if(!first)return 'This ticket is no longer open.'
  const batch=barBatch(g,first)
  if(batch.length<2)return orderBlocker(g,first)??'No other orders waiting.'
  // Start together always includes the owner's drink. Teammates can
  // share the rest of the round when the final payment clears.
  for(const q of batch)if(q===first||matchesOwner(g,q))q.ownerPrep=true
  checkOut(g,batch,true)
  pullPaid(g)
  return null
}

export function scorePrep(g: Game, id: string, accuracy: number, readings?: readonly number[]): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order || order.assigned !== 'player' || order.status !== 'making' || order.remedy || order.precision!==null) return 'No active prep for this ticket.'
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1) return 'Invalid timing score.'
  if(readings){
    const p=g.products.find(q=>q.id===order.items[0].productId)!
    const concern=taste(p,order,readings,character(order)==='particular')
    if(concern)order.concern=concern
  }
  order.precision = accuracy
  return null
}

const employeeOn = (g: Game, order: Order) => g.staff.find(e => e.id === order.assigned)
const ticketCost = (g: Game, order: Order) => cents(ingredientCost(order.ingredients) +
  order.items.reduce((sum,item) => {
    const p = g.products.find(p => p.id === item.productId)!
    return sum + (p.temp ? 0 : p.cost * item.qty)
  }, 0))

function removeTicket(g: Game, order: Order): void {
  const employee = employeeOn(g, order)
  // A cup on the pass no longer occupies the barista. Overtime ends
  // at the call, even when the guest takes longer to walk over.
  const finish=order.status==='ready'||order.status==='packed'?order.readyAt:g.time
  if(employee)payLate(g,employee,finish)
  g.orders.splice(g.orders.indexOf(order), 1)
  releasePrints(g,order)
}

function lose(g: Game, order: Order, declined: boolean): void {
  settlePickup(g,order)
  if (order.status !== 'waiting') {
    g.today.waste = cents(g.today.waste + ticketCost(g, order) - returnGifts(g, order))
  }
  departing(g,order)
  removeTicket(g, order)
  adjustReputation(g, declined ? -.028 : -.047)
  recordLoss(g, declined ? 'Declined' : 'Timed out',
    order.paid!==undefined ? `Refunded ${money(amountDue(order))} to ${order.customer}.` :
    declined ? `Turned away ${order.customer}.` : `${order.customer} left before ordering.`)
}

export function dismissOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order) return 'This ticket is no longer open.'
  lose(g, order, true)
  return null
}

function rate(g: Game, order: Order, rng:Draws, employee?: Employee): number {
  const elapsed = waitPressure(g,order)
  const hospitality = employee ? employee.hospitality+(trained(employee,'counter')?10:0) : 76
  const room = order.takeaway ? 0 : (comfort(g) - 50)/90
  const price=order.items[0].qty===order.party?
    order.items[0].price/g.products.find(p=>p.id===order.items[0].productId)!.suggested:
    order.items.reduce((sum,item)=>{
      const p=g.products.find(p=>p.id===item.productId)!
      return sum+(p.temp?item.price/p.suggested*item.qty:0)
    },0)/order.party
  const value = clamp((1.04 - price)*1.8, -.8, .4)
  // Near misses still get credit. Repeatedly stopping at the beginning
  // of each step produces an under-extracted or unfinished order.
  const rushed = order.precision===null?0:Math.max(0,1-order.precision/.68)
  const care = (hospitality - 65)/105 + (order.precision ?? 0)*.32 - 1.68*rushed*rushed
  const conversation=order.takeaway?0:focusSpot(g,order,atmosphere(g).noise).noise
  const focus=order.activity==='laptop'||order.activity==='read'
  const ambience=focus?clamp((.36-conversation)*1.4,-.85,.12):
    order.party>1&&conversation>.2&&conversation<.8?.1:0
  const exacting=character(order)==='particular'
  const attention=satisfaction(order)+(exacting?(order.precision??.66)*.61-.58:0)
  const variation = (random(rng) - .5)*1.18
  const familiar=employee&&!order.concern&&remembers(g,order,employee)
  const recognition=familiar==='check'?.18:familiar?.1:0
  const score=4.6 + recognition + room + ambience + attention + value + care - elapsed*elapsed*2.55 + variation
  if(!order.concern)return clamp(Math.round(score),1,5)
  // A fresh cup repairs the drink. A credit acknowledges the inconvenience
  // without fixing the taste, which matters more to a particular guest.
  if(order.remedy==='remake')return clamp(Math.round(score+.12),1,5)
  if(order.remedy==='credit')return clamp(Math.round(score-(exacting?.72:.4)),1,4)
  return clamp(Math.round(score-(exacting?1.42:1.02)),1,3)
}

function review(g: Game, order: Order, rating: number,rng:Draws): string {
  if(order.concern){
    if(order.remedy==='remake')return rating>=4?
      'They made a fresh one without a fuss. The second cup was just right.':
      'The replacement was good, but I waited a long time.'
    const reason=complaint(order.concern)
    return reason+(order.remedy==='credit'?' They took a little off the bill.':' I mentioned it at the counter.')
  }
  const good = order.takeaway ? ['Packed up and ready in no time!', 'Best stop on my route.', 'Worth the detour.'] :
    order.activity==='laptop'?['I got so much done here.', 'Good spot to settle in and work.']:
    order.activity==='read'?['I got through another chapter.', 'Nice spot to read with a drink.']:
    order.party>1?['Loved the atmosphere.', 'A good place to catch up.']:
    ['Loved the atmosphere.', 'Exactly the break I needed.']
  if(order.engaged)good.unshift('They made time for a proper conversation.')
  if(order.reply==='confirm')good.unshift('They read everything back and got it just right.')
  const fair = ['A good stop. I’d come back.', 'Nice little find on this block.', 'Friendly service.']
  const bad = !order.takeaway&&(order.activity==='laptop'||order.activity==='read')&&atmosphere(g).noise>.61?
    ['A little noisy for me.', 'Beautiful spot, but I couldn’t concentrate.'] :
    order.precision!==null && order.precision<.36 ?
    [character(order)==='particular'&&order.modifier?'I’d asked for '+order.modifier.toLowerCase()+'. The result wasn’t quite right.':'The order felt rushed.', 'I was hoping for more care with my order.'] :
    waitPressure(g,order)>.52 ?
      ['The wait was a little long.', 'I was hoping for faster service.', 'Too slow for my lunch break.'] :
      ['A bit expensive for what I got.', 'I expected a little more for the price.']
  return pick(rng, rating >= 5 ? good : rating >= 4 ? fair : bad)
}

export function serveOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order || order.status !== 'ready') return 'This order isn’t ready yet.'
  const employee = employeeOn(g, order)
  const concern=cupProblem(g,order,character(order)==='particular')
  if(concern)order.concern=concern
  handedOff(g,order)
  const cashier=order.till&&g.staff.find(e=>e.id===order.till!.id)
  const host=cashier??employee
  const partner=cashier&&cashier!==employee?cashier:undefined
  const rng=afternoonDraws(g,'service '+order.customer)
  const rating = rate(g, order, rng, host)
  const care = order.concern&&!order.remedy ? 0 : order.precision===null?1:clamp(order.precision/.5,0,1)
  const tipChance = ((rating - 2) * .21 + (order.regular ? .08 : 0))*care
  const gratuity = random(rng) < tipChance ? (.07 + random(rng)*.13) : 0
  const technique = order.concern?0:clamp(((order.precision ?? 0)-.3)/.7,0,1)
  const price=amountDue(order)
  // The posted dish return sign changes the ordinary service tip,
  // independently of a gratuity earned by hand-finishing a drink.
  const serviceFactor=!order.takeaway&&g.house?.clearing==='return'?.86:1
  // A good pour earns a little more for that cup alone. Retail purchases
  // never inflate a gratuity, even if they ride on the espresso receipt.
  const retail=order.items.reduce((sum,i)=>sum+(g.products.find(p=>p.id===i.productId)?.category==='merch'?i.price*i.qty:0),0)
  const lead=order.items[0]
  const handmade=g.products.find(p=>p.id===lead.productId)?.temp?lead.price+upcharge(order.modifier):0
  const tips = cents(Math.max(0,price-retail)*gratuity*serviceFactor + .1*technique*handmade)
  const daily = g.today
  // Staff take their own tips at the counter. Older ledgers keep the
  // amounts already booked in the till, including on a mid-shift load.
  // Count one finished ticket. A second employee gets credit for
  // their own register work and half the gratuity down to the cent.
  if(partner){
    const checkouts=daily.checkouts??={}
    checkouts[partner.id]=(checkouts[partner.id]??0)+1
  }
  const retained = host ? 0 : tips
  let tipLine=tips?' + '+money(tips)+' tip':''
  if (host && tips) {
    const paid = daily.staffTips ??= {}
    const share=partner&&employee?cents(tips/2):tips
    paid[host.id]=cents((paid[host.id]??0)+share)
    tipLine=' + '+money(share)+' tip for '+host.name.split(' ')[0]
    if(employee&&employee!==host&&tips>share){
      paid[employee.id]=cents((paid[employee.id]??0)+tips-share)
      tipLine+=' + '+money(cents(tips-share))+' tip for '+employee.name.split(' ')[0]
    }
  }
  g.money = cents(g.money + price + retained)
  daily.sales = cents(daily.sales + price)
  daily.tips = cents(daily.tips + retained)
  daily.costOfGoods = cents(daily.costOfGoods + ticketCost(g, order))
  daily.served++
  const dining=daily.dining??={here:0,away:0,cups:0,ceramics:0}
  if(order.takeaway)dining.away++
  else dining.here++
  if(Object.keys(order.ingredients).length){
    if(order.takeaway)dining.cups+=order.party
    else dining.ceramics+=order.party
  }
  daily.ratings.push(rating)
  let gift=''
  let purchase:Gift|undefined
  for (const item of order.items) {
    const product = g.products.find(p => p.id === item.productId)!
    product.sold += item.qty
    if(product.category==='merch'){
      if(!order.takeaway)purchase=packedGift(g,product,item.qty)
      const mark=product.printed??g.brand
      gift=' · '+item.qty+' × '+item.name+' · '+mark.name+(previousPrint(product,g.brand)?' (earlier print)':'')
    }
    daily.productNames[product.id] ??= item.name
    daily.byProduct[product.id] = (daily.byProduct[product.id] || 0) + item.qty
  }
  if (employee) {
    employee.served++
    if(daily.byEmployee)daily.byEmployee[employee.id]=(daily.byEmployee[employee.id]??0)+1
    // Practice teaches routine service gradually. Training can exceed the
    // experience ceiling and is much faster than relying on shift time.
    if(employee.served%90===0 && employee.speed<88){
      employee.speed++
      log(g,employee.name+' has served '+employee.served+' orders. Speed +1.')
    }
    if(employee.served%120===0 && employee.hospitality<88 && rating>=4){
      employee.hospitality++
      log(g,employee.name+' earned a compliment after '+employee.served+' orders. Hospitality +1.')
    }
  }
  g.regulars[order.customer] = (g.regulars[order.customer] ?? 0) + 1
  const main=order.items[0]
  const product=g.products.find(p=>p.id===main.productId)!
  const prior=g.visits[order.customer]
  // In older saves an in-flight call could be assigned to a walk-in.
  // Count that handoff, but preserve the guest's own profile and usual.
  const oldPickup=prior && order.persona==='Office run' && order.party===3 &&
    order.takeaway && order.quote==='I called ahead for the group order.'
  // A team order is still a personal visit. Carry a chat or drink concern
  // forward, but keep the guest’s own seating and group preferences.
  handoffLesson(g,order,rating,employee)
  const hosts=oldPickup?undefined:meet(g,order,host)
  const round=order.preorder?prior.round:recordRound(g,order)
  const own=product.temp?portionsFor(product,order.modifier):{}
  const topic=order.engaged?order.topic:prior?.topic
  const conversations=(prior?.conversations??0)+(order.topic!==undefined?1:0)

  g.visits[order.customer] = oldPickup ? {...prior,day:g.day,rating} : {
    day:g.day, favorite:main.productId, rating, itemName:main.name,
    ...(hosts?{hosts}:{}),
    ...(round?{round}:{}),
    base:product.base, temp:product.temp, persona:order.persona, modifier:order.modifier,
    party:order.preorder?prior.party:order.party, takeaway:order.preorder?prior.takeaway:order.takeaway,
    wantsSeat:order.preorder?prior.wantsSeat:order.wantsSeat, reply:order.reply,
    ...(order.concern?{concern:order.concern,remedy:order.remedy}:{}),
    topic,
    ...(topic!==undefined&&(order.engaged||prior?.topicAs)?{topicAs:order.engaged?order.persona:prior?.topicAs}:{}),
    ...(conversations?{conversations}:{}),
    // Drink preferences outlast a visit for a pastry, souvenir or lemonade.
    // A signature drink may combine oat milk with whipped cream, or
    // decaf beans with matcha. Don't infer a restriction from those.
    oat:!!(own.oat&&(!own.cream||order.modifier==='Oat milk'))||!!(prior?.oat&&!own.milk),
    decaf:!!(own.decaf&&(!own.matcha||order.modifier==='Decaf'))||!!(prior?.decaf&&!own.beans),
  }
  if(!oldPickup)rememberUsual(order,prior,g.visits[order.customer])
  adjustReputation(g, (rating - g.reputation) * .024)
  settlePickup(g,order,rating)
  if (!order.takeaway) {
    let activity=order.activity??(order.party>1?'chat':'break')
    const stay=seatingTime(order.persona,activity,random(rng),order.tableLimit,focusSpot(g,order,0).stay)
    const until=seatUntil(g,order.customer,stay)
    if(activity==='laptop'&&until-g.time<20||activity==='read'&&until-g.time<12)activity='break'
    const side=product.temp?order.items.slice(1).find(item=>g.products.some(p=>p.id===item.productId&&p.category==='bakery')):undefined
    g.guests.push({customer:order.customer,portrait:order.portrait,party:order.party,activity,since:g.time,until,
      chairs:order.chairs,companions:order.companions,ratingIndex:daily.ratings.length-1,
      ...(order.mealLeft!==undefined?{mealLeft:order.mealLeft}:{}),
      ...(side?{pastry:side.productId,portions:side.qty}:{}),
      ...(purchase?{gift:purchase}:{}),
    })
  }else departing(g,order)
  removeTicket(g, order)
  if(random(rng)<(order.concern?(order.remedy?.44:.78):.18)){
    const guest=order.takeaway?undefined:g.guests.at(-1)
    const line=review(g,guest?.activity&&guest.activity!==order.activity?{...order,activity:guest.activity}:order,rating,rng)
    if(order.takeaway)log(g,`${order.customer} · ${rating}★ “${line}”`,'review')
    else g.guests.at(-1)!.feedback=line
  }
  respondToNoise(g)
  log(g, `${order.customer} paid ${money(price)}${tipLine}${gift}.`, 'sale')
  return null
}

// Give the owner first pick before a free employee takes the oldest ticket.
// Even a shift ending mid-order finishes the ticket, with overtime in wages.
const soloWait=2.25
export const pickupAt = (order: Order) => order.arrivedAt + soloWait

export function registerWait(g:Game,at=g.time){
  const split=g.staff.some(e=>e.role==='cashier'&&scheduled(g,e,at))&&
    g.staff.some(e=>e.role!=='cashier'&&scheduled(g,e,at))
  return split?.45:soloWait
}

// An agreed early departure is a firm handoff. Don't assign a new
// ticket expected to run past it. Unexpected remakes are still paid.
function leavingEarly(g:Game,e:Employee){
  const r=g.today.relief
  return r?.id===e.id&&!r.keep&&!r.late
}

export function ownerUntil(g:Game,o:Order):number|null {
  if(!atRegister(o)||o.passed||!matchesOwner(g,o)||g.phase!=='open')return null
  // A staff-only forecast has nobody waiting to claim a preferred
  // ticket. A pass the owner demonstrated still needs its usual time.
  const h=g.today.featured
  if(h?.simulated&&!h.owner&&!(h.focus?.role===g.ownerFocus&&h.focus?.passed))return null
  // Hold at most one ticket. Help with the rest of the line while the
  // owner works the bar or has a finished order on the pass.
  if(g.orders.some(q=>q.assigned==='player'||q.ownerPrep)||
    g.orders.find(q=>atRegister(q)&&!q.passed&&matchesOwner(g,q))!==o)return null
  const limit=o.arrivedAt+Math.min(10.5,.42*o.patience)
  let until=0
  for(const e of g.staff){
    if(!onDuty(g,e))continue
    // Leave a little room to finish another handoff and catch a guest
    // before they walk, or for the barista to pick up before clocking out.
    const at=Math.min(limit,shiftEnd(g,e)-1.5)
    const backup=staffMinutes(g,o,e,at)
    if(leavingEarly(g,e)&&at+backup>shiftEnd(g,e))continue
    until=Math.max(until,Math.min(at,o.arrivedAt+o.patience-backup-2.25))
  }
  return until>g.time&&until>=pickupAt(o)&&!stockIssue(g,o)?until:null
}

export function teamPickupAt(g:Game,o:Order){
  if(o.checkoutAt!==undefined||o.batchAt!==undefined||o.ownerPrep)return Infinity
  if(o.pickupAt!==undefined)return prepAt(o)
  if(o.passed||o.paid!==undefined)return o.arrivedAt
  const held=ownerUntil(g,o)
  if(held!==null)return held
  // A person stationed on the till can greet arrivals while a second
  // worker handles the bar. Keep the first lesson and solo service open
  // for a moment so the player can choose to make the drink.
  const wait=registerWait(g)
  let at=pickupAt(o)
  if(o.patience!==60&&wait<soloWait){
    // An arrival during the lesson waits their turn. Switching which
    // ticket the owner is looking at has no effect on the queue.
    const first=g.orders.find(atRegister)
    const lesson=first?.patience===60&&!first.passed?pickupAt(first):0
    at=Math.max(lesson,o.arrivedAt+wait)
  }
  // A free closer can still greet someone who joined before the doors
  // shut. Keep first refusal with the owner until the final few seconds.
  // Compute the cutoff from arrival so pausing or taking a smaller tick
  // never moves it closer to closing time.
  const close=g.closeHour*60
  if(at<close||g.time>=close||o.arrivedAt>=close)return at
  // In a simulated shift a player who took every payment is already
  // coming to the till and can finish the final transaction after close.
  const h=g.today.featured
  if(h?.simulated&&h.owner>0&&h.owner===h.taken)return at
  if(!g.staff.some(e=>scheduled(g,e)&&shiftEnd(g,e)===close))return at
  return close-Math.min(.1,(close-o.arrivedAt)/2)
}

export function passToTeam(g:Game,id:string):Result {
  const order=g.orders.find(o=>o.id===id)
  if(!order||g.event||ownerUntil(g,order)===null)return 'This ticket is no longer held for you.'
  const focus=focusSample(g)
  if(focus){
    focus.passed++
    focus.passWait+=g.time-order.arrivedAt
  }
  order.passed=true
  // A busy crew will get the passed ticket at the next opening. Only
  // start() consumes its reserved stock, no matter who takes it first.
  workLine(g)
  return null
}

interface Assignment {employee:Employee;order:Order;register?:boolean}
export const ringing=(o:Order,id:string)=>o.till?.id===id&&o.checkoutAt!==undefined

// Briefly prefer the barista on a single paid drink. If that window
// closes, an idle cashier can take over even during a long clock step.
const baristaWait=1.5
export const cashierBackupAt=(o:Order)=>o.paidAt===undefined?-Infinity:o.paidAt+baristaWait

// Bookings and simple shelf sales can be handed over directly.
function counterDrink(o:Order){
  return !o.preorder&&o.patience!==48&&Object.keys(o.ingredients).length>0
}

// A lone worker can take a pair of payments when the second guest risks
// leaving. A barista can also clear a slow line this way. A cashier
// already has a quick readback built into their ordinary prep time.
function soloPair(g:Game,e:Employee,order:Order,waiting:Order[]){
  if(leavingEarly(g,e)||g.orders.some(o=>o.status==='waiting'&&o.pickupAt!==undefined))return false
  const rail=waiting.filter(o=>o.paid!==undefined)
  if(rail.length)return rail.length===1&&rail[0].till?.id===e.id&&rail[0].paidAt===g.time
  const next=waiting.find(o=>o!==order&&atRegister(o))
  if(!next||!counterDrink(next))return false
  const finish=g.time+staffMinutes(g,order,e)
  if(finish+staffMinutes(g,next,e)>shiftEnd(g,e))return false
  return next.arrivedAt+next.patience<=finish+1.5||e.role!=='cashier'&&g.time-order.arrivedAt>=2*soloWait
}

function splitCounter(g:Game,waiting:Order[],idle:Employee[]):Assignment|undefined{
  const order=waiting.find(atRegister)
  // Someone completing a timed transaction can hear the next order
  // immediately. Its payment will come at the end.
  const justPaid=g.orders.some(q=>q.till&&q.paidAt===g.time)
  if(!order||!counterDrink(order)||!justPaid&&terminalAt(g)>g.time||
    g.orders.some(q=>q.checkoutAt!==undefined))return
  const solo=!g.staff.some(e=>e!==idle[0]&&onDuty(g,e))
  const employee=idle.find(e=>(solo||e.role==='cashier')&&shiftEnd(g,e)>cashierPaymentAt(g,order,e))
  if(!employee||solo&&!soloPair(g,employee,order,waiting))return
  return {employee,order,register:true}
}

function cashierPaymentAt(g:Game,o:Order,e:Employee){
  const recall=remembers(g,o,e)
  const readback=recall==='usual'?-.11:recall?.12:0
  // A short readback may finish before the reader has cleared the
  // preceding check. Both hands and the terminal must be available.
  const readAt=g.time+cents((tillStep(o)+readback)*(trained(e,'counter')?.81:1))
  return Math.max(readAt,terminalAt(g))
}

function workLine(g:Game){
  for(const {employee,order,register} of planStaff(g)){
    if(register){
      order.till={id:employee.id,start:g.time}
      order.checkoutAt=cashierPaymentAt(g,order,employee)
      delete order.passed
      acknowledged(g,order,false)
    }else start(g,order,employee)
  }
}

// Select the oldest tickets unless a guest is close to walking out. Group
// assignment lets a fast generalist leave the grinder to a barista while
// taking the register. With at most three staff there are six arrangements.
export function planStaff(g:Game,preview=false):Assignment[] {
  let idle=g.staff.filter(e=>onDuty(g,e)&&!g.orders.some(o=>o.assigned===e.id&&o.status==='making'||ringing(o,e.id)))
  if(!idle.length)return []
  let waiting=g.orders.filter(o=>o.status==='waiting'&&!o.ownerPrep&&o.checkoutAt===undefined&&o.batchAt===undefined&&
    (preview?ownerUntil(g,o)===null:teamPickupAt(g,o)<=g.time)&&!stockIssue(g,o))
  if(!waiting.length)return []
  // The promise is for finished drinks. Count down to the latest start,
  // while catching a walk-in who would leave during the round.
  const due=waiting.find(o=>o.pickupAt!==undefined&&teamPickupAt(g,o)<=g.time)
  const prep=due?Math.min(...idle.map(e=>staffMinutes(g,due,e))):0
  // Paid drinks remain in payment order and gain urgency as they wait.
  // After one long round, a stream of walk-ins cannot keep jumping ahead.
  const urgent=3.5
  const slack=(o:Order)=>o.pickupAt!==undefined?o.pickupAt-g.time-o.duration:
    o.paidAt===undefined?o.arrivedAt+o.patience-g.time-prep:o.paidAt+urgent-g.time
  waiting.sort((a,b)=>{
    const eligible=Number(teamPickupAt(g,a)>g.time)-Number(teamPickupAt(g,b)>g.time)
    if(eligible)return eligible
    if(Math.min(slack(a),slack(b))<=urgent)return slack(a)-slack(b)
    return a.arrivedAt-b.arrivedAt
  })
  const counter=splitCounter(g,waiting,idle)
  const atTill=counter?[counter]:[]
  if(counter)idle=idle.filter(e=>e!==counter.employee)
  // A single terminal only serves one party at a time. Continue to
  // work through the already paid queue and any telephone pickups.
  const next=!counter&&terminalAt(g)<=g.time?waiting.find(atRegister):undefined
  waiting=waiting.filter(q=>q===next||!atRegister(q))
  if(!waiting.length||!idle.length)return atTill
  // The barista will take a lone drink. When more tickets pile up a
  // free cashier can help make them between payments.
  if(waiting.length===1&&g.time<cashierBackupAt(waiting[0])&&
    Object.keys(waiting[0].ingredients).length){
    const backup=idle.filter(e=>e.role!=='cashier')
    if(backup.length||g.staff.some(e=>onDuty(g,e)&&e.role!=='cashier'&&
      g.orders.some(o=>o.assigned===e.id&&o.status==='making'&&o.readyAt<=g.time+baristaWait)))idle=backup
    if(!idle.length)return atTill
  }
  let n=Math.min(waiting.length,idle.length)
  const costs=waiting.slice(0,n).map(order=>idle.map(employee=>{
    const prep=staffMinutes(g,order,employee)
    const finish=Math.max(g.time,teamPickupAt(g,order))+prep
    const late=finish-order.arrivedAt-order.patience
    const extra=Math.max(0,finish-shiftEnd(g,employee))
    if(extra&&leavingEarly(g,employee))return Infinity
    // Give a learner a chance on the next quiet ticket. Deadlines,
    // overtime and a queue of waiting parties take precedence.
    const lesson=waiting.length===1&&late<=-5&&!extra&&practicing(g,order,employee)
    return prep+.68*extra+(late>0?120+late:0)-(lesson?Math.min(4,prep*.68):0)
  }))
  let best=Infinity,team:number[]=[]
  const current:number[]=[]
  function match(i:number,busy:number,cost:number){
    if(cost>=best)return
    if(i===n){best=cost;team=current.slice(0,n);return}
    for(let j=0;j<idle.length;j++)if(!(busy&1<<j)){
      current[i]=j
      match(i+1,busy|1<<j,cost+costs[i][j])
    }
  }
  match(0,0,0)
  // At most one teammate can have promised an early finish today.
  // Keep the rest of the team moving even if that person can't take
  // any new work before the agreed handoff.
  if(!team.length&&n>1){
    n--
    match(0,0,0)
  }
  return [...atTill,...team.map((j,i)=>({employee:idle[j],order:waiting[i]}))]
}

export function processOrders(g: Game): Order|undefined {
  let lastSale:Order|undefined
  for (const order of [...g.orders]) {
    if(order.status==='packed'&&!onTheWay(g,order))order.status='ready'
    if(order.checkoutAt!==undefined&&g.time>=order.checkoutAt)charge(g,order,!order.till)
    if(order.batchAt!==undefined&&g.time>=order.batchAt)delete order.batchAt
    if (order.status === 'making' && g.time >= order.readyAt) {
      // A short black cools while the rest of a mixed round is being
      // finished. Starting the pickup clock here mustn't reset its age.
      const cup=order.bar?.find(j=>j.cup===0&&j.tool==='finish')
      if(cup&&order.remedy!=='remake'&&order.readyAt-cup.to>.25)order.cupAt=cup.to
      delete order.bar
      order.status = 'ready'
      if (order.assigned !== 'player') {
        if(crewCheck(g,order,employeeOn(g,order)!))continue
        // Pastries, retail and advance pickups go straight into the
        // waiting customer's hands. Drinks get a call at the pass.
        if(order.pickupAt===undefined&&(order.preorder||order.patience===48||!Object.keys(order.ingredients).length)){
          if(serveOrder(g,order.id)===null)lastSale=order
          continue
        }
      }else{
        const lead=g.products.find(p=>p.id===order.items[0].productId)!
        const issue=quickConcern(g,order,lead,character(order)==='particular')
        if(issue)order.concern=issue
      }
      if(onTheWay(g,order))order.status='packed'
      else if(missesCall(g,order,atmosphere(g).noise))order.missedCall=true
    }
    if (atRegister(order) && g.time >= order.arrivedAt + order.patience) lose(g, order, false)
    if(order.status==='ready'&&g.time>=repeatAt(order))callAgain(g,order)
    if(order.status==='ready'&&g.time>=collectAt(order)){
      if(!order.remedy&&cupProblem(g,order,character(order)==='particular')){
        const remedy=g.house?.complaints??'remake'
        if(makeRight(g,order.id,remedy))makeRight(g,order.id,'credit')
      }
      if(order.status==='ready'&&serveOrder(g,order.id)===null)lastSale=order
    }
  }
  workLine(g)
  pullPaid(g)
  return lastSale
}
