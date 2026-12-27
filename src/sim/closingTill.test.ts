import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,hire,MINUTES_PER_SECOND,openDay,schedule,setHours,startOrder,tick,validateGame} from './index'
import {cents} from './common'
import {teamPickupAt} from './service'

function lastGuest(minutes:number,cashier=false,earlier=false){
  const g=createGame(4)
  assert.equal(setHours(g,7,9),null)
  assert.equal(hire(g,'jo'),null)
  if(earlier)assert.equal(schedule(g,'jo',7,8,'barista'),null)
  if(cashier)assert.equal(hire(g,'mei'),null)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  o.arrivedAt=g.time=540-minutes
  o.patience=25
  g.nextArrival=g.nextIncident=600
  delete g.approaching
  delete g.walkIns
  assert(validateGame(g))
  return {g,o}
}

test('a closer helps the last guest before clocking out and receives overtime through the call',()=>{
  for(const [minutes,cashier] of [[1.9,false],[.04,true]] as const){
    const {g,o}=lastGuest(minutes,cashier)
    const at=teamPickupAt(g,o)
    assert(at>g.time&&at<540)
    const copy=structuredClone(g)
    tick(g,(at-g.time)/MINUTES_PER_SECOND)
    const worker=g.staff.find(e=>e.id===o.assigned)!
    assert(worker)
    assert.equal(o.startedAt,at)
    assert(o.readyAt>540)
    const wages=g.staff.filter(e=>e.hired).reduce((sum,e)=>sum+2*e.wage,0)
    const overtime=cents(worker.wage*(o.readyAt-540)/60)
    assert(validateGame(g))
    tick(g,60)
    tick(copy,60)
    assert.equal(g.phase,'report')
    assert.equal(g.today.served,1)
    assert.equal(g.today.lost,0)
    assert.equal(g.today.wages,cents(wages+overtime))
    assert.deepEqual(g.today,copy.today)
    assert(validateGame(g))
  }
})

test('an owner taking the last order keeps it and an earlier worker stays off duty',()=>{
  const {g,o}=lastGuest(1.5)
  tick(g,.8/MINUTES_PER_SECOND)
  assert.equal(startOrder(g,o.id),null)
  tick(g,60)
  assert.equal(g.today.served,1)
  assert.equal(g.today.wages,32)
  assert(!g.today.byEmployee?.jo)
  assert(validateGame(g))
  const {g:off,o:q}=lastGuest(1.5,false,true)
  assert.equal(teamPickupAt(off,q),q.arrivedAt+2.25)
  tick(off,60)
  assert.equal(off.today.served,0)
  assert.equal(off.today.wages,16)
  assert(validateGame(off))
})
