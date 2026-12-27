import {ownerShift} from './ownerShift'
import {carryDeliveries,nextDelivery,receiveDue} from './deliveries'
import {hourArrival,oneHour,rememberHour} from './hourClock'
import {atRegister,collectAt,repeatAt} from './checkout'
import {onRota} from './week'
import {queueReferral} from './referrals'
import {recordAttendance,restoreRota,openRota} from './relief'
import { MINUTES_PER_SECOND, RENT } from './catalog'
import { fixedCosts, makeStaff } from './business'
import { cashChange, cents, ledger, log, money, pick, spend, spending } from './common'
import { arrive, followWalkIn, nextArrival, setWalkIn } from './customers'
import { maintainEquipment, makeEquipment } from './equipment'
import { lastCall, leaveTables, respondToNoise } from './house'
import { scheduleIncident, triggerIncident } from './events'
import { expireInventory, makeInventory, restock } from './inventory'
import { expireBakery, finishBatches, makeProducts, prepareMorning, repeatCandidates, restoreSpecial, setRefill, unloadAt } from './products'
import {drinkMinutes} from './round'
import { scorePrep, teamPickupAt, cashierBackupAt, processOrders } from './service'
import { openingHelp, settleSupplier } from './recovery'
import { bookMorning, preorderPlan, queuePreorder } from './preorder'
import type { Game, Order, Result, Weather } from './types'

export function createGame(seed = 2026): Game {
  return {
    version:1, seed:seed >>> 0, sequence:0,
    brand:{name:'Honey & Oak', logo:'sun', color:'#285441'},
    phase:'planning', day:1, time:420, openHour:7, closeHour:15, weather:'Sunny',
    money:1150, reputation:4, products:makeProducts(), inventory:makeInventory(),
    autoRestock:true, equipment:makeEquipment(), autoService:true, batches:[], staff:makeStaff(),
    decor:{
      theme:'oak', unlocked:['oak'],
      layout:['plant','stool',null,'bench','sofa',null,'bistro','bistro','lamp','bistro',null,'bistro'],
    },
    campaigns:[], orders:[], guests:[], event:null, today:ledger(1), history:[], log:[],
    regulars:{}, visits:{}, nextArrival:0, nextIncident:0, recentIncidents:[],
    demand:1, delay:1, budget:300, loan:0,
  }
}

export function openDay(g: Game, lessonTime=30): Result {
  if (g.phase !== 'planning') return 'This shift has already started.'
  const help = openingHelp(g)
  if (help) return help.message
  openRota(g)
  g.phase = 'open'
  delete g.dawnBake
  g.time = g.openHour * 60
  g.nextIncident = scheduleIncident(g,true)
  log(g, `${g.brand.name} is open for day ${g.day}.`)
  const pickup=preorderPlan(g)
  if(pickup||queueReferral(g)){
    // The pickup is waiting outside. Give the batch a short head start
    // without replacing the first walk-in or holding back the morning rush.
    if(pickup)queuePreorder(g,pickup.ticket)
    setWalkIn(g,g.time+3)
    return null
  }
  arrive(g,g.day === 1)
  setWalkIn(g, Math.max(nextArrival(g), g.time + (g.day === 1 && g.orders.length ? lessonTime : 0)))
  return null
}

// Load the first walk-in's model while the player is still setting up.
// Use the real ticket generator on a private copy. A later menu change
// can alter who comes in, so this hint must never reserve a guest.
export function firstPortrait(g:Game){
  if(g.phase!=='planning')return
  const copy=structuredClone({...g,history:[] as Game['history']})
  copy.history=g.history.slice()
  if(openDay(copy))return
  return copy.orders[0]?.portrait
}

// Reserve a short section of the sidewalk. Store gaps instead of
// timestamps so weather or a promotion can move the whole group together.
// A new order, a handoff or a save can't replace someone mid-stride.
export function stageWalkIns(g:Game){
  const line=g.walkIns
  if(!line||!g.approaching)return
  let at=g.nextArrival+line.reduce((sum,q)=>sum+q.after,0)
  const live=oneHour(g)
  while(line.length<6&&at<g.nextArrival+(live?4.6:14)){
    if(live&&at>=g.today.featured!.end)break
    const slot=live?hourArrival(g,line.length):undefined
    if(slot!==undefined&&(slot>=g.today.featured!.end||slot>g.nextArrival+4.6))break
    const next=slot===undefined?nextArrival(g,at):Math.max(at+.25,slot)
    if(next>=g.closeHour*60)break
    followWalkIn(g,next,next-at)
    at=next
  }
}

export function planNextWalkIn(g:Game){
  const queued=g.walkIns?.shift()
  if(queued){
    if(oneHour(g)&&g.time<g.today.featured!.end){
      const h=g.today.featured!
      h.slot=(h.slot??1)+1
    }
    g.nextArrival=g.time+queued.after
    g.approaching=queued.customer
    stageWalkIns(g)
    return
  }
  const h=g.today.featured
  let at=hourArrival(g)
  // A decision can bring a guest forward or hold them up. Advance by
  // visitor, so a shifted timestamp never admits the same party twice.
  if(h&&at!==undefined){
    while(at!==undefined&&at<=g.time&&at<h.end){
      h.slot=(h.slot??1)+1
      at=hourArrival(g)
    }
    if(at!==undefined&&at<h.end)h.slot=(h.slot??1)+1
  }
  if(at===undefined)setWalkIn(g,nextArrival(g))
  else if(at===g.today.featured!.end)setWalkIn(g,nextArrival(g,at))
  else setWalkIn(g,at)
  stageWalkIns(g)
}

function settle(g: Game): void {
  delete g.afternoon
  delete g.tillFreeAt
  rememberHour(g)
  carryDeliveries(g)
  const beforeClose = g.today.waste
  expireBakery(g)
  const afterBakery = g.today.waste
  expireInventory(g)
  g.today.wasteAtClose = {
    bakery:cents(afterBakery - beforeClose),
    pantry:cents(g.today.waste - afterBakery),
  }
  const {wages, premium, interest, power} = fixedCosts(g)
  if(premium)g.today.weekPremium=premium
  spend(g,'rent',RENT)
  spend(g,'wages',wages)
  recordAttendance(g)
  leaveTables(g,true)
  g.today.ownerShift=ownerShift(g)
  for(const e of g.staff)if(e.extended){
    e.endHour--
    delete e.extended
  }
  restoreRota(g)
  if (interest) spend(g,'other',interest)
  if(power){
    g.today.power=power
    spend(g,'other',power)
  }
  settleSupplier(g)
  if (g.budget && spending(g.today) > g.budget) {
    log(g, `Spending exceeded today's target by ${money(spending(g.today) - g.budget)}.`, 'loss')
  }
  for (const product of g.products) restoreSpecial(product,g.day)
  g.phase = 'report'
  g.history.push(g.today)
  log(g, `Closed with ${g.today.served} sales. Cash flow ${money(cashChange(g.today))}.`)
}

export function closeDay(g: Game): Result {
  if (g.phase !== 'open') return 'The doors are already closed.'
  if (g.event) return 'Resolve the current event first.'
  g.phase = 'closing'
  lastCall(g)
  delete g.approaching
  delete g.walkIns
  if (!g.orders.length) settle(g)
  else log(g, 'Doors closed. Finish the remaining tickets.')
  return null
}

// Holds are one opening only. Saved refill targets and standing service
// instructions are independent of the day's cash decisions.
export function nextDay(g: Game, holds?: ReadonlySet<string>, repeats?: ReadonlySet<string>, pickup?:boolean): Result {
  if (g.phase !== 'report') return 'Finish the current shift first.'
  bookMorning(g,pickup)
  const choices = repeats?.size ? repeatCandidates(g).filter(row=>repeats.has(row.id)) : []
  g.phase = 'planning'
  for (const {id,target} of choices) setRefill(g,id,target)
  g.day++
  g.time = g.openHour * 60
  g.weather = pick<Weather>(g,['Sunny','Sunny','Overcast','Overcast','Rain','Heat','Cold'])
  g.today = ledger(g.day)
  g.campaigns = g.campaigns.filter(c => c.untilDay >= g.day)
  g.delay = g.demand = 1
  receiveDue(g)
  if (g.autoRestock && !holds?.has('pantry') && restock(g)) log(g, 'Automatic order skipped. Not enough cash to refill to par.', 'loss')
  if (!holds?.has('service')) maintainEquipment(g)
  prepareMorning(g,holds)
  return null
}

// Jump directly between timestamps when something in the world changes. No
// simulation step depends on the frame interval, even at accelerated speed.
export function nextChange(g: Game, target: number): number {
  let at = nextDelivery(g,target)
  if(g.tillFreeAt&&g.tillFreeAt>g.time&&g.orders.some(atRegister))at=Math.min(at,g.tillFreeAt)
  if (g.phase === 'open') at = Math.min(at, g.nextArrival, g.nextIncident, g.closeHour * 60)
  for (const batch of g.batches) at = Math.min(at,unloadAt(g,batch))
  for (const guest of g.guests) {
    at=Math.min(at,guest.until,guest.noiseAt??Infinity)
    if(guest.activity==='call'&&guest.since!==undefined){
      const end=guest.since+6+guest.portrait%5
      if(end>g.time)at=Math.min(at,end)
    }
  }
  for (const reset of g.clearing??[]) at = Math.min(at,reset.due)
  const arrival=g.today.sick?.relief?.start
  if(arrival&&arrival>g.time)at=Math.min(at,arrival)
  for (const employee of g.staff) {
    // If a barista clocks out with a paid ticket still waiting, the
    // owner or an available coworker must take over at that instant.
    if(employee.endHour*60>g.time&&g.orders.some(o=>(o.till||o.pickupAt!==undefined)&&o.status==='waiting'))
      at=Math.min(at,employee.endHour*60)
    if (onRota(g,employee) && employee.startHour * 60 > g.time) at = Math.min(at, employee.startHour*60)
  }
  for (const order of g.orders) {
    if(order.pickupAt!==undefined&&order.pickupAt>g.time)at=Math.min(at,order.pickupAt)
    if(order.checkoutAt!==undefined)at=Math.min(at,order.checkoutAt)
    if(order.batchAt!==undefined)at=Math.min(at,order.batchAt)
    if(atRegister(order))at = Math.min(at, order.arrivedAt + order.patience)
    if(order.status==='ready')at=Math.min(at,collectAt(order),repeatAt(order))
    if (order.status === 'making') at = Math.min(at,order.readyAt)
    if (order.status === 'waiting') {
      const pickup = teamPickupAt(g,order)
      if (pickup > g.time) at = Math.min(at,pickup)
      const backup=cashierBackupAt(order)
      if(backup>g.time)at=Math.min(at,backup)
    }
  }
  return at
}

// Live service can hold the final table for the handoff animation. The
// game remains at a valid closing checkpoint. A normal tick settles it once.
export const holdForPickup=Symbol('holdForPickup')
export function tick(g: Game, seconds: number, beforeClose?: (shop:Game,finalSale?:Order)=>void|typeof holdForPickup): void {
  if (!Number.isFinite(seconds) || seconds <= 0 || g.phase === 'planning' || g.phase === 'report' || g.event) return
  const boundary=g.phase==='open'&&oneHour(g)&&g.closeHour*60>g.today.featured!.end?
    g.today.featured!.end:Infinity
  if(g.time>=boundary)return
  const target = Math.min(boundary,g.time + seconds * MINUTES_PER_SECOND)
  while (true) {
    receiveDue(g)
    finishBatches(g)
    leaveTables(g)
    const sale=processOrders(g)
    // A call can end or a party can leave while a reader waits.
    if(g.guests.some(q=>q.noiseAt!==undefined))respondToNoise(g)
    if (g.phase === 'open' && g.time >= g.closeHour*60) {
      g.phase = 'closing'
      delete g.approaching
      delete g.walkIns
    }
    if (g.phase === 'closing') {
      if (!g.orders.length) {
        if(beforeClose?.(g,sale)===holdForPickup)return
        settle(g)
        return
      }
    } else {
      if (g.time >= g.nextArrival) {
        arrive(g)
        planNextWalkIn(g)
      }
      if (g.time >= g.nextIncident) {
        triggerIncident(g)
        return
      }
    }
    if (g.time >= target){if(g.time===boundary)rememberHour(g);return}
    g.time = nextChange(g,target)
  }
}

// Practice is untimed for the person at the controls. On return the shop
// accounts for the work itself, independent of device speed or hesitation.
// The same scheduler runs for the other barista, arrivals and closing.
export function finishLead(g:Game,id:string,accuracy:number,readings?:readonly number[],through=false):Result{
  if(g.event)return 'Resolve the current decision first.'
  const error=scorePrep(g,id,accuracy,readings)
  if(error)return error
  const o=g.orders.find(o=>o.id===id)!
  let until=o.readyAt
  if(!through&&(o.items.length>1||o.party>1)){
    const p=g.products.find(p=>p.id===o.items[0].productId)!
    const single=p.temp?drinkMinutes(g,p,1,o.modifier):1.2
    const measured=o.bar?.filter(j=>j.cup===0).at(-1)?.to??o.startedAt
    until=Math.min(until,Math.max(measured,o.startedAt+single*g.delay))
  }
  tick(g,Math.max(1e-8,(until-g.time)/MINUTES_PER_SECOND))
  return null
}

// Simulation clients that want to play all the way to the pass can let
// the entire round run. An incident, a walkout or closing still intervenes.
export function finishOrder(g:Game,id:string,accuracy:number,readings?:readonly number[]){
  return finishLead(g,id,accuracy,readings,true)
}
