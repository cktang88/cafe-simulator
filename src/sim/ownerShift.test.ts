import {test} from 'node:test'
import assert from 'node:assert/strict'
import {closeDay,createGame,dismissOrder,hire,nextDay,openDay,schedule,setDaysOff,setHours,startOrder,validateGame} from './index'
import {carryHours,ownerLoad,ownerPace,ownerShift,slowFrom} from './ownerShift'
import {ownerMinutes} from './tasting'

test('posted hours and gaps in a shared rota determine owner workload, including overlap, sick calls and days off',()=>{
  const g=createGame()
  setHours(g,6,20)
  hire(g,'jo')
  hire(g,'mei')
  schedule(g,'jo',6,12,'barista')
  schedule(g,'mei',10,16,'cashier')
  const until=20*60
  assert.deepEqual(ownerShift(g,until),{from:360,until,solo:240,work:520})
  setDaysOff(g,'mei',[0])
  assert.equal(ownerLoad(g,until),11)
  assert.equal(slowFrom(g),17*60)
  g.today.sick={id:'jo',at:9*60,until:12*60}
  assert.equal(ownerLoad(g,until),12.5)
  assert.equal(ownerShift(g,until).solo,11*60)
  g.today.sick.relief={id:'theo',start:10*60,paid:33}
  assert.equal(ownerLoad(g,until),11.5)
  assert.equal(ownerShift(g,until).solo,9*60)
})

test('an eighteen-hour solo day slows handling, keeps espresso flow stable and changes tomorrow’s stamina',()=>{
  const g=createGame(113)
  setHours(g,5,23)
  for(const p of g.products)p.enabled=p.id==='latte-hot'
  openDay(g)
  assert.equal(slowFrom(g),13*60)
  assert.equal(ownerPace(g,13*60),1)
  assert.equal(ownerPace(g,18*60),1.3)
  const first=g.orders[0]
  const minutes=ownerMinutes(g,first)
  const slow=structuredClone(g)
  slow.time=slow.orders[0].arrivedAt=22*60
  assert(ownerMinutes(slow,slow.orders[0])>minutes*1.5)
  for(const run of [g,slow]){
    const o=run.orders[0]
    assert.equal(startOrder(run,o.id),null)
    const j=o.bar!.find(x=>x.tool==='group')!
    assert(Math.abs(j.to-j.from-28/60)<1e-8)
  }
  assert(slow.orders[0].duration>first.duration)
  const day=createGame(66)
  setHours(day,5,23)
  openDay(day)
  dismissOrder(day,day.orders[0].id)
  day.time=23*60-1
  assert.equal(closeDay(day),null)
  assert(validateGame(JSON.parse(JSON.stringify(day))))
  const copy=structuredClone(day)
  copy.today.ownerShift!.work=0
  assert(!validateGame(copy))
  nextDay(day)
  assert.equal(carryHours(day),3)
  assert.equal(ownerPace(day,10*60),1)
  assert.equal(slowFrom(day),10*60)
  assert(ownerPace(day,11*60)>1)
  setHours(day,9,17)
  assert.equal(carryHours(day),0)
  assert.equal(slowFrom(day),undefined)
  assert(validateGame(day))
})

test('a short close restores the owner overnight and old ledgers carry no invented fatigue',()=>{
  const g=createGame()
  setHours(g,5,23)
  openDay(g)
  dismissOrder(g,g.orders[0].id)
  g.time+=6*60
  closeDay(g)
  assert.equal(g.today.ownerShift?.solo,360)
  nextDay(g)
  assert.equal(carryHours(g),0)
  delete g.history[0].ownerShift
  assert.equal(carryHours(g),0)
  assert(validateGame(g))
})
