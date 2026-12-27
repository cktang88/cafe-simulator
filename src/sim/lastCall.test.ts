import assert from 'node:assert/strict'
import {test} from 'node:test'
import {activityNow,closeDay,createGame,finishOrder,MINUTES_PER_SECOND,nextDay,openDay,serveOrder,setHouse,startOrder,tick,validateGame} from './index'
import {seatUntil} from './house'

function cafe(left:number,activity:'laptop'|'read'='laptop'){
  const g=createGame(702)
  setHouse(g,{service:'here'})
  openDay(g)
  const first=g.orders[0]
  const close=g.closeHour*60
  g.time=first.arrivedAt=close-left
  g.nextIncident=close+15
  g.nextArrival=close+10
  delete g.approaching
  first.activity=activity
  assert.equal(startOrder(g,first.id),null)
  assert.equal(finishOrder(g,first.id,1),null)
  return {g,first,close}
}

test('a reader packs ahead of posted close and is given a full short table booking when time permits',()=>{
  const {g,close,first}=cafe(30,'read')
  assert.equal(serveOrder(g,first.id),null)
  const q=g.guests[0]
  const stars=g.today.ratings[0]
  assert(q.until<close&&q.until>=close-8)
  assert.equal(seatUntil(g,q.customer,9),g.time+9)
  assert.equal(activityNow(g,q),'read')
  g.time=q.until-2
  assert.equal(activityNow(g,q),'break')
  tick(g,4/MINUTES_PER_SECOND)
  assert(!g.guests.length)
  assert.equal(g.today.ratings[0],stars)
  tick(g,30/MINUTES_PER_SECOND)
  assert.equal(g.phase,'report')
  assert.equal(g.time,close)
  assert.equal(g.today.lastCall,undefined)
  assert(validateGame(g))
})

test('a late ceramic cup gets time to finish without making the player wait or starting a laptop session',()=>{
  const {g,close,first}=cafe(3)
  assert.equal(serveOrder(g,first.id),null)
  const q=g.guests[0]
  assert.equal(activityNow(g,q),'break')
  assert(q.until>=g.time+8&&q.until<=g.time+13)
  q.feedback='Thanks for letting me finish.'
  const cash=g.money
  tick(g,3/MINUTES_PER_SECOND)
  assert.equal(g.phase,'report')
  assert.equal(g.time,q.until)
  assert.equal(g.log.find(l=>l.kind==='review')?.time,q.until)
  assert(g.time>close)
  assert.equal(g.today.served,1)
  assert.equal(g.money,Number((cash-g.today.rent).toFixed(2)))
  assert.equal(g.guests.length,0)
  assert(validateGame(g))
})

test('unexpected early closing cuts a long visit short exactly once and survives a day change',()=>{
  const {g,first}=cafe(160)
  assert.equal(serveOrder(g,first.id),null)
  const q=g.guests[0]
  const doors=g.time
  const stars=g.today.ratings[0]
  assert(stars>1&&q.until>g.time+35)
  q.feedback='I got so much done here.'
  assert.equal(closeDay(g),null)
  assert.equal(g.today.lastCall,doors)
  assert.equal(g.phase,'report')
  assert(g.time>=doors+8&&g.time<=doors+13)
  assert.equal(g.today.ratings[0],stars-1)
  assert.equal(g.visits[q.customer].rating,stars-1)
  assert.match(g.log.find(l=>l.kind==='review')!.text,/earlier than posted/)
  assert(closeDay(g))
  assert.equal(g.today.ratings[0],stars-1)
  assert(validateGame(g))
  assert.equal(nextDay(g),null)
  assert(validateGame(g))
  assert.equal(g.today.lastCall,undefined)
  g.today.lastCall=g.time
  assert(!validateGame(g))
})

test('calling time while a drink is on the pass lets the person collect, finish and go',()=>{
  const {g,first}=cafe(140)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'closing')
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  assert.equal(serveOrder(copy,first.id),null)
  const q=copy.guests[0]
  assert.equal(activityNow(copy,q),'break')
  tick(copy,.1)
  assert.equal(copy.phase,'report')
  assert.equal(copy.time,q.until)
  assert(validateGame(copy))
})
