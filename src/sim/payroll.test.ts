import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  arrangeCover,closeDay,createGame,dismissOrder,extendShift,extensionQuote,fire,fixedCosts,hire,
  nextDay,openDay,projectedWages,reliefRequest,schedule,setDaysOff,tick,validateGame,type Game,
} from './index'
import {ledger,cents} from './common'
import {hoursSoFar,payLate,payroll,weeklyWage} from './payroll'
import {openingPlan} from './opening'
import {hiringPlan,hireForShift} from '../management/shiftPlan'
import {decodeSave} from '../state'

function saturday(worked=8){
  const g=createGame(64)
  assert.equal(hire(g,'jo'),null)
  g.day=6
  g.history=[1,2,3,4,5].map(day=>({...ledger(day),hours:{jo:worked},wages:16*worked}))
  g.today=ledger(g.day)
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=5
  for(const p of g.products)if(p.category==='bakery')p.stock=0
  assert.ok(validateGame(g))
  return g
}
function finish(g:Game){
  g.nextIncident=1441
  tick(g,1200)
  assert.equal(g.phase,'report')
  assert.ok(validateGame(g))
}

test('the same worker earns time and a half after 40 hours and starts fresh Monday',()=>{
  let g=saturday()
  assert.equal(weeklyWage(16,40),640)
  assert.equal(weeklyWage(16,56),1024)
  for(let day=6;day<=7;day++){
    assert.equal(projectedWages(g),192)
    assert.equal(fixedCosts(g).premium,64)
    assert.equal(openDay(g),null)
    finish(g)
    const late=(g.today.lateMinutes?.jo??0)/60
    assert.equal(g.today.weekPremium,cents(64+late*8))
    assert.equal(g.today.wages,cents(128+cents(late*16)+g.today.weekPremium))
    const plan=openingPlan(g)
    assert.equal(plan.fixed.wages,day===6?192:128)
    g=decodeSave(JSON.stringify({stage:'play',game:g}))!.game
    assert.equal(nextDay(g),null)
    assert.equal(projectedWages(g),plan.fixed.wages)
  }
  assert.equal(hoursSoFar(g,'jo'),0)
  assert.equal(fixedCosts(g).premium,0)
})

test('an extension can cross the threshold and an old ordinary quote cannot be used',()=>{
  const g=saturday(7.5)
  assert.equal(schedule(g,'jo',7,9,'barista'),null)
  assert.equal(openDay(g),null)
  g.time=480
  const offer=extensionQuote(g,'jo')!
  assert.equal(offer.cost,20)
  assert.equal(offer.wages,52)
  g.history[0].hours!.jo=7
  assert.ok(extendShift(g,'jo',offer.confirmation))
  assert.equal(extendShift(g,'jo',extensionQuote(g,'jo')!.confirmation),null)
  assert.equal(projectedWages(g),48)
})

test('late minutes pay once and only the portion beyond the threshold earns extra',()=>{
  const g=saturday(7.5),e=g.staff[0]
  assert.equal(schedule(g,'jo',7,9,'barista'),null)
  g.history[0].hours!.jo=7.75
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  g.nextArrival=g.nextIncident=700
  g.time=571.5
  const before=g.money
  payLate(g,e,570)
  payLate(g,e,549)
  payLate(g,e,571.5)
  assert.equal(g.today.wages,8.4)
  assert.equal(g.money,cents(before-8.4))
  assert.equal(g.today.lateMinutes?.jo,31.5)
  assert.equal(fixedCosts(g).premium,2.2)
  assert.equal(projectedWages(g),34.2)
  assert.ok(validateGame(g))
  g.today.lateMinutes={jo:32}
  assert.equal(validateGame(g),false)
  g.today.lateMinutes={mei:1}
  assert.equal(validateGame(g),false)
  g.today.lateMinutes={jo:31.5}
  g.today.wages=8.39
  assert.equal(validateGame(g),false)
})

test('shortened attendance, one-day swaps and rehires all use actual prior work',()=>{
  const g=saturday()
  const request=reliefRequest(g)!
  assert.equal(request.savings,48)
  assert.equal(arrangeCover(g,'theo',request.confirm),null)
  assert.equal(projectedWages(g),144+26)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  g.time=480
  assert.equal(fixedCosts(g,g.time).premium,8)
  assert.equal(closeDay(g),null)
  assert.equal(g.today.wages,96+26+8)
  assert.equal(g.today.hours?.jo,1)
  assert.equal(g.today.hours?.theo,undefined)
  assert.equal(nextDay(g),null)
  assert.equal(fire(g,'jo'),null)
  assert.equal(projectedWages(g),0)
  const [full,rush]=hiringPlan(g)!.offers.get('jo')!
  assert.equal(full.wages,192)
  assert.equal(rush.wages,72)
  assert.equal(hireForShift(g,rush),null)
  assert.equal(projectedWages(g),72)
  assert.equal(setDaysOff(g,'jo',[6]),null)
  assert.equal(projectedWages(g),0)
})

test('old attendance records stay readable and a premium cannot exceed the wages paid',()=>{
  const g=saturday()
  for(const day of g.history)delete day.hours
  assert.equal(projectedWages(g),128)
  assert.ok(validateGame(g))
  g.history[1].weekPremium=129
  assert.equal(validateGame(g),false)
  delete g.history[1].weekPremium
  g.today.weekPremium=5
  assert.equal(validateGame(g),false)
  delete g.today.weekPremium
  const malformed:Record<string,number>[]=[{}, {jo:-1},{jo:NaN},{jo:0},{eve:3},{jo:1}]
  for(const lateMinutes of malformed){
    g.today.lateMinutes=lateMinutes
    assert.equal(validateGame(g),false)
  }
})

test('the relief worker’s paid guarantee does not enter the absent person’s timecard',()=>{
  const g=saturday()
  g.today.sick={id:'jo',at:550,until:900,relief:{id:'mei',start:565,paid:110}}
  assert.equal(payroll(g).premium,16)
  assert.equal(payroll(g).wages,144)
})

test('the receipt quotes one change to the recurring shift at tomorrow’s actual pay rate',()=>{
  const g=saturday()
  assert.equal(hire(g,'mei'),null)
  for(const expected of [24,16]){
    assert.equal(openDay(g),null)
    assert.equal(dismissOrder(g,g.orders[0].id),null)
    assert.equal(closeDay(g),null)
    const before=structuredClone(g)
    const {shorter,fixed}=openingPlan(g)
    assert.deepEqual(g,before)
    assert.equal(shorter!.id,'jo')
    assert.equal(shorter!.savings,expected)
    assert.equal(nextDay(g),null)
    const copy=structuredClone(g)
    const {id,start,hour}=shorter!
    const p=copy.staff.find(e=>e.id===id)!
    assert.equal(schedule(copy,id,start?hour:p.startHour,start?p.endHour:hour,p.role),null)
    assert.equal(cents(fixed.wages-projectedWages(copy)),expected)
    assert.ok(validateGame(copy))
  }
})

test('a receipt never recommends uncovered hours on the next day or later in the week',()=>{
  for(const daysOff of [[6],[0]]){
    const g=saturday()
    assert.equal(hire(g,'mei'),null)
    // Only Jo can trim an hour. Mei covers that edge tomorrow in
    // the second case, but she will be off every Monday.
    assert.equal(schedule(g,'mei',7,8,'cashier'),null)
    assert.equal(setDaysOff(g,'mei',daysOff),null)
    assert.equal(openDay(g),null)
    assert.equal(dismissOrder(g,g.orders[0].id),null)
    assert.equal(closeDay(g),null)
    assert.equal(openingPlan(g).shorter,undefined)
  }
})

test('a shortened recurring shift that crosses forty hours quotes only the earned half-rate premium',()=>{
  const g=saturday(6.5)
  assert.equal(hire(g,'mei'),null)
  assert.equal(schedule(g,'mei',7,8,'cashier'),null)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert.equal(closeDay(g),null)
  const {shorter,fixed}=openingPlan(g)
  assert.equal(shorter!.start,true)
  assert.equal(shorter!.hour,8)
  assert.equal(shorter!.savings,20)
  assert.equal(nextDay(g),null)
  assert.equal(schedule(g,'jo',8,15,'barista'),null)
  assert.equal(cents(fixed.wages-projectedWages(g)),20)
})
