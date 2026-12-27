import {test} from 'node:test'
import assert from 'node:assert/strict'
import {closeDay,createGame,finishOrder,nextDay,openDay,serveOrder,setHouse,startOrder,tick,validateGame} from './sim'
import {finishPickup,liveStep} from './lastPickup'

function closing(service:'here'|'takeaway'){
  const g=createGame(702)
  setHouse(g,{service})
  openDay(g)
  const first=g.orders[0]
  assert.equal(startOrder(g,first.id),null)
  assert.equal(finishOrder(g,first.id,1),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'closing')
  assert(validateGame(g))
  return {g,first}
}

test('the last automatic pickup holds a valid save and settles once, with identical time, sales and costs',()=>{
  for(const mode of ['here','takeaway'] as const){
    const {g,first}=closing(mode)
    const reference=structuredClone(g)
    tick(reference,12)
    const last=liveStep(g,12)
    assert.equal(last,first)
    assert.equal(g.phase,'closing')
    assert.equal(g.orders.length,0)
    assert.equal(g.guests.length,Number(mode==='here'))
    assert.equal(g.history.length,0)
    assert(validateGame(g))
    const saved=JSON.parse(JSON.stringify(g))
    tick(saved,.1)
    assert(validateGame(saved))
    finishPickup(g)
    assert.deepEqual(g,reference)
    assert.deepEqual(saved,JSON.parse(JSON.stringify(reference)))
    finishPickup(g)
    assert.deepEqual(g,reference)
    assert.equal(nextDay(g),null)
    assert(validateGame(g))
  }
})

test('a manual handoff can continue straight to the receipt, never past an unpaid ticket',()=>{
  const {g,first}=closing('here')
  finishPickup(g)
  assert.equal(g.phase,'closing')
  assert.equal(g.today.served,0)
  assert.equal(serveOrder(g,first.id),null)
  assert(validateGame(g))
  finishPickup(g)
  assert.equal(g.phase,'report')
  assert.equal(g.today.served,1)
  assert(validateGame(g))
})

