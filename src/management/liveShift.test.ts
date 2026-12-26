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
