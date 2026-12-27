import assert from 'node:assert/strict'
import {test} from 'node:test'
import {arrive,bookPickup} from './customers'
import {heldPayments} from './checkout'
import {prepAt} from './phone'
import {createGame,hire,MINUTES_PER_SECOND,openDay,tick,validateGame} from './index'

test('the worker leaves time to make a promised round before starting another long ticket',()=>{
  const g=createGame(7)
  assert.equal(hire(g,'jo'),null)
  assert.equal(openDay(g),null)
  arrive(g)
  arrive(g)
  assert(bookPickup(g,'matcha',435))
  const [,second,group,caller]=g.orders
  assert.equal(group.party,3)
  tick(g,(prepAt(caller)-g.time-.01)/MINUTES_PER_SECOND)
  assert.equal(caller.status,'waiting')
  assert.equal(second.status,'making')
  const saved=JSON.parse(JSON.stringify(g))
  assert(validateGame(saved))
  for(const shop of [g,saved]){
    tick(shop,(second.readyAt-shop.time+.01)/MINUTES_PER_SECOND)
    const pending=shop.orders.find(o=>o.id===caller.id)!
    assert.equal(pending.startedAt,second.readyAt)
    assert.equal(pending.assigned,'jo')
    assert(pending.readyAt<=caller.pickupAt!)
    assert.equal(shop.orders.find(o=>o.id===group.id)?.status,'waiting')
    tick(shop,(caller.pickupAt!-shop.time-.01)/MINUTES_PER_SECOND)
    assert.equal(pending.status,'packed')
    assert.equal(pending.paid,undefined)
    assert.equal(heldPayments(shop),group.total)
    tick(shop,10)
    assert.equal(shop.today.served,4)
    assert.equal(shop.today.lost,0)
    assert(validateGame(shop))
  }
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(saved)))
})

test('even a cashier covering the bar alone can pack the promised drinks before pickup on a quiet morning',()=>{
  const g=createGame(7)
  hire(g,'mei')
  openDay(g)
  assert(bookPickup(g,'matcha',435))
  const caller=g.orders[1]
  tick(g,(caller.pickupAt!-g.time-.01)/MINUTES_PER_SECOND)
  assert.equal(caller.status,'packed')
  assert.equal(caller.assigned,'mei')
  assert.equal(heldPayments(g),0)
  assert(validateGame(g))
})
