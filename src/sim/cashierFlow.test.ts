import assert from 'node:assert/strict'
import {test} from 'node:test'
import {arrive} from './customers'
import {tillStep} from './checkout'
import {createGame,hire,MINUTES_PER_SECOND,openDay,tick,validateGame} from './index'

function morning(){
  const shop=createGame(37)
  assert.equal(hire(shop,'jo'),null)
  assert.equal(hire(shop,'mei'),null)
  assert.equal(openDay(shop),null)
  arrive(shop)
  arrive(shop)
  assert.equal(shop.orders.length,3)
  return shop
}

test('a cashier can hear a short request during a long receipt but cannot take two payments on one reader',()=>{
  const g=morning()
  for(let i=0;i<2;i++){
    tick(g,(i?g.orders[i-1].checkoutAt!-g.time:2.25)/MINUTES_PER_SECOND)
    assert(g.orders[i].till)
  }
  const [,long,short]=g.orders
  assert(tillStep(short)<tillStep(long))
  tick(g,(long.checkoutAt!-g.time)/MINUTES_PER_SECOND)
  assert.equal(short.till?.start,long.paidAt)
  const clear=long.paidAt!+tillStep(long)
  assert.equal(short.checkoutAt,clear)
  const save=JSON.parse(JSON.stringify(g))
  assert(validateGame(save))
  for(const shop of [g,save]){
    tick(shop,(clear-shop.time-.001)/MINUTES_PER_SECOND)
    assert.equal(shop.orders[2].paidAt,undefined)
    tick(shop,.002/MINUTES_PER_SECOND)
    assert.equal(shop.orders[2].paidAt,clear)
    tick(shop,9)
    assert.equal(shop.today.served,3)
    assert(validateGame(shop))
  }
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(save)))
})


test('a spare cashier can take a paid drink at the same time during a long tick and a live shift',()=>{
  const g=createGame(9)
  hire(g,'jo')
  hire(g,'mei')
  openDay(g)
  for(let i=0;i<3;i++)arrive(g)
  tick(g,5.7/MINUTES_PER_SECOND)
  const short=JSON.parse(JSON.stringify(g))
  const order=g.orders[3],release=order.paidAt!+1.5
  assert(validateGame(short))
  assert.equal(order.status,'waiting')
  tick(g,8/MINUTES_PER_SECOND)
  for(let i=0;i<40;i++)tick(short,.2/MINUTES_PER_SECOND)
  assert.equal(order.startedAt,release)
  assert.equal(order.assigned,'mei')
  for(const key of ['today','visits','money','inventory','orders'] as const)assert.deepEqual(short[key],g[key])
  assert(validateGame(short))
  assert(validateGame(g))
})
