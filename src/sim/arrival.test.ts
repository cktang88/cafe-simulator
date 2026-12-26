import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bookPickup,customerPortrait} from './customers'
import {createGame,openDay,closeDay,startOrder,finishOrder,serveOrder,MINUTES_PER_SECOND,tick,validateGame} from './index'

test('a visitor on the sidewalk stays the same person through a sale, pickup and a reload',()=>{
  let served=0
  for(let seed=1;seed<96;seed++){
    const g=createGame(seed)
    openDay(g)
    const expected=g.approaching
    assert(expected)
    const first=g.orders[0]
    assert.notEqual(customerPortrait(expected),first.portrait)
    assert.equal(startOrder(g,first.id),null)
    assert.equal(finishOrder(g,first.id,.95),null)
    assert.equal(serveOrder(g,first.id),null)
    if(seed%2===0){
      assert(bookPickup(g,'matcha'))
      assert.notEqual(customerPortrait(expected),g.orders[0].portrait)
    }
    const copy=structuredClone(g)
    assert(validateGame(copy))
    const at=g.nextArrival
    tick(copy,(at-g.time+.001)/MINUTES_PER_SECOND)
    const guest=copy.orders.find(o=>o.arrivedAt===at)
    if(guest){
      assert.equal(guest.customer,expected)
      assert.equal(guest.portrait,customerPortrait(expected))
      served++
    }
  }
  assert(served>50)
})

test('the walk-in identity is optional on old saves and clears on closing',()=>{
  const g=createGame(47)
  openDay(g)
  assert(validateGame({...g,approaching:undefined}))
  for(const approaching of ['invalid','Aiko',g.orders[0].customer,null,[]]){
    assert(!validateGame({...g,approaching}))
  }
  assert.equal(closeDay(g),null)
  assert(!g.approaching)
  assert(validateGame(g))
})
