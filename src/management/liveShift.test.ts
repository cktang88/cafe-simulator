import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,finishOrder,hire,openDay,passToTeam,schedule,setOwnerFocus,startOrder,tick,validateGame} from '../sim'
import {arrive} from '../sim/customers'
import {liveShift} from './liveShift'

function shop(){
  const g=createGame(114)
  hire(g,'jo')
  hire(g,'mei')
  schedule(g,'jo',9,15,'barista')
  schedule(g,'mei',7,8,'cashier')
  openDay(g)
  for(let i=0;i<6;i++)arrive(g)
  return g
}

test('a live roster prefers on-duty crew and owner requests, without assigning or charging during review',()=>{
  const g=shop()
  setOwnerFocus(g,'requests')
  const before=structuredClone(g)
  const plan=liveShift(g)
  assert.equal(plan.working.length,1)
  assert.equal(plan.assignments[0].person.id,'mei')
  assert.equal(plan.next?.id,'jo')
  assert.ok(plan.assignments[0].quote)
  assert.ok(plan.assignments[0].next)
  assert.notEqual(plan.ticket,plan.assignments[0].next)
  assert.equal(plan.ticket,plan.held)
  assert.deepEqual(g,before)
  assert.equal(passToTeam(g,plan.ticket!.id),null)
  assert.notEqual(liveShift(g).ticket,plan.ticket)
  assert.equal(liveShift(g).assignments[0].order?.assigned,'mei')
  assert.ok(validateGame(g))
})

test('ready and in-progress owner tickets outrank the queue and a finished record updates once',()=>{
  const g=shop()
  const help=liveShift(g).ticket!
  assert.equal(startOrder(g,help.id),null)
  assert.equal(liveShift(g).ticket,help)
  assert.equal(finishOrder(g,help.id,.87),null)
  assert.equal(liveShift(g).ticket,help)
  tick(g,5)
  assert.ok(validateGame(g))
})

test('staff who finished their shift show up after the next arrivals',()=>{
  const g=shop()
  g.time=480
  g.orders=[g.orders[0]]
  g.orders[0].passed=true
  assert.equal(liveShift(g).ticket,g.orders[0])
  const {working,assignments,next}=liveShift(g)
  assert.equal(working.length,0)
  assert.equal(next?.id,'jo')
  assert.equal(assignments[0].person.id,'jo')
  assert.equal(assignments[1].upcoming,false)
  assert.equal(assignments[1].duty,false)
  assert.equal(assignments[1].quote,undefined)
})

test('On-call staff appear at their exact arrival and leave the roster at the promised end',()=>{
  const g=shop()
  g.day=10
  g.time=575
  g.staff[0].endHour=14
  g.today.sick={id:'jo',at:574.5,until:840,relief:{id:'sam',start:590,paid:80}}
  const before=liveShift(g)
  assert.equal(before.working.length,0)
  assert.equal(before.next?.id,'sam')
  assert.equal(before.assignments.find(a=>a.person.id==='jo')?.sick,true)
  assert.equal(before.assignments[0].starting,590)
  assert.equal(before.assignments[0].ending,840)
  g.time=590
  const here=liveShift(g)
  assert.deepEqual(here.working.map(a=>a.person.id),['sam'])
  g.time=810
  assert.equal(liveShift(g).working[0].quote,undefined)
  g.time=840
  assert.equal(liveShift(g).working.length,0)
})

test('someone still at the till gets help before a staff pickup or someone already on the way',()=>{
  const g=shop()
  const [staff,owner]=g.orders
  Object.assign(staff,{status:'ready',paid:staff.total,assigned:'mei',readyAt:g.time})
  Object.assign(owner,{status:'ready',paid:owner.total,assigned:'player',readyAt:g.time,missedCall:true})
  assert.equal(liveShift(g).ticket,owner)
  owner.calledBackAt=g.time
  const {ticket,assignments}=liveShift(g)
  assert.equal(ticket!.status,'waiting')
  assert.notEqual(ticket,assignments[0].next)
  g.orders=[staff,owner]
  assert.equal(liveShift(g).ticket,staff)
  g.orders.shift()
  assert.equal(liveShift(g).ticket,undefined)
})
