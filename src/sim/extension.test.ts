import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  closeDay,createGame,extendShift,extensionQuote,fixedCosts,hire,nextDay,
  openDay,projectedWages,schedule,setBudget,setHours,tick,validateGame,type Game,
} from './index'

function shop(end=8,close=15){
  const g=createGame(21)
  assert.equal(setHours(g,7,close),null)
  assert.equal(hire(g,'jo'),null)
  assert.equal(schedule(g,'jo',7,end,'barista'),null)
  return g
}
function reload(g:Game):Game{
  const copy=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(copy))
  return copy
}

test('only the last hour of an open shift can be extended, once, within opening hours and the ten-hour cap',()=>{
  const g=shop(10)
  assert.equal(extensionQuote(g,'jo'),undefined)
  assert.equal(openDay(g),null)
  assert.equal(extensionQuote(g,'jo'),undefined)
  g.time=540
  const quote=extensionQuote(g,'jo')!
  assert.equal(quote.until,11)
  assert.equal(quote.cost,16)
  assert.equal(extensionQuote(g,'mei'),undefined)
  assert.equal(extendShift(g,'mei',quote.confirmation)!==null,true)
  assert.equal(extendShift(g,'jo',quote.confirmation),null)
  g.time=612
  assert.equal(extensionQuote(g,'jo'),undefined)
  assert.ok(extendShift(g,'jo',quote.confirmation))
  for(const [end,close] of [[15,15],[17,20]]){
    const locked=shop(end,close)
    assert.equal(openDay(locked),null)
    locked.time=(end-1)*60
    assert.equal(extensionQuote(locked,'jo'),undefined)
  }
  const done=shop()
  assert.equal(openDay(done),null)
  done.time=480
  assert.equal(extensionQuote(done,'jo'),undefined)
})

test('an authorized extra hour is paid at close and the next shift reverts, including a reload while closing',()=>{
  const g=shop()
  assert.equal(openDay(g),null)
  const initial=structuredClone(g)
  const offer=extensionQuote(g,'jo')!
  assert.equal(offer.wages,32)
  assert.equal(offer.overBudget,0)
  assert.equal(offer.cashGap,0)
  assert.deepEqual(g,initial)
  assert.equal(extendShift(g,'jo',offer.confirmation),null)
  assert.equal(g.money,initial.money)
  assert.equal(g.today.wages,0)
  assert.equal(projectedWages(g),32)
  assert.equal(fixedCosts(g).total-fixedCosts(initial).total,16)
  assert.equal(g.staff[0].endHour,9)
  const closed=reload(g)
  assert.equal(closeDay(closed),null)
  assert.ok(extendShift(closed,'jo',offer.confirmation))
  const restored=reload(closed)
  tick(restored,80)
  assert.equal(restored.phase,'report')
  assert.equal(restored.today.wages,32)
  assert.equal(restored.staff[0].endHour,8)
  assert.equal(restored.staff[0].extended,undefined)
  assert.equal(nextDay(restored),null)
  assert.equal(projectedWages(restored),16)
  assert.equal(restored.today.wages,0)
  reload(restored)
})

test('a changed budget, overdue payroll or another extension requires a fresh pay quote',()=>{
  const g=shop()
  assert.equal(hire(g,'mei'),null)
  assert.equal(schedule(g,'mei',7,8,'cashier'),null)
  assert.equal(openDay(g),null)
  const first=extensionQuote(g,'jo')!
  assert.equal(setBudget(g,58),null)
  g.money=50
  g.today.wages=1.5
  const guard=structuredClone(g)
  assert.ok(extendShift(g,'jo',first.confirmation))
  assert.deepEqual(g,guard)
  const now=extensionQuote(g,'jo')!
  assert.equal(now.wages,48.5)
  assert.equal(now.overBudget,fixedCosts(g).total+1.5+16-58)
  assert.equal(now.cashGap,fixedCosts(g).total+16-50)
  assert.equal(extendShift(g,'mei',extensionQuote(g,'mei')!.confirmation),null)
  assert.ok(extendShift(g,'jo',now.confirmation))
  const updated=extensionQuote(g,'jo')!
  assert.equal(extendShift(g,'jo',updated.confirmation),null)
  assert.equal(updated.wages,63.5)
  reload(g)
})

test('overtime starts after the extended finish, without double billing an older end time',()=>{
  const g=shop()
  assert.equal(openDay(g),null)
  assert.equal(extendShift(g,'jo',extensionQuote(g,'jo')!.confirmation),null)
  const ticket=g.orders[0]
  g.time=539
  g.nextArrival=600
  g.nextIncident=605
  ticket.arrivedAt=g.time-11
  assert.equal(closeDay(g),null)
  tick(g,.01)
  const o=g.orders[0]
  assert.equal(o.assigned,'jo')
  assert.ok(o.readyAt>540)
  const extra=Math.round((o.readyAt-540)*16/60*100)/100
  const restored=reload(g)
  tick(restored,80)
  assert.equal(restored.today.wages,32+extra)
  assert.equal(restored.staff[0].endHour,8)
  reload(restored)
})

test('bad saved extensions are rejected without touching normal saves',()=>{
  const g=shop(10)
  assert.ok(validateGame(g))
  g.staff[0].extended=true
  assert.equal(validateGame(g),false)
  assert.equal(openDay(g),null)
  assert.equal(validateGame(g),false)
  delete g.staff[0].extended
  g.staff[1].extended=true
  assert.equal(validateGame(g),false)
  delete g.staff[1].extended
  reload(g)
})
