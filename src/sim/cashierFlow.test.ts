import assert from 'node:assert/strict'
import {test} from 'node:test'
import {arrive} from './customers'
import {atRegister,heldPayments,tillStep} from './checkout'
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

test('an overloaded solo barista takes two consecutive payments before returning to the grinder',()=>{
  const g=createGame(1)
  hire(g,'jo')
  openDay(g)
  for(let i=0;i<3;i++)arrive(g)
  assert.equal(g.orders.length,4)
  const [first,a,b,c]=g.orders
  tick(g,2.25/MINUTES_PER_SECOND)
  assert.equal(first.assigned,'jo')
  tick(g,(first.readyAt-g.time+.001)/MINUTES_PER_SECOND)
  assert.equal(a.till?.start,first.readyAt)
  assert.equal(a.till?.id,'jo')
  assert(atRegister(b))
  tick(g,(a.checkoutAt!-g.time+.001)/MINUTES_PER_SECOND)
  assert.equal(a.paid,a.total)
  assert.equal(a.status,'waiting')
  assert.equal(b.till?.start,a.paidAt)
  assert.equal(b.paid,undefined)
  assert(atRegister(c))
  assert(validateGame(g))
  const bad=structuredClone(g)
  bad.orders.find(o=>o.id===b.id)!.till!.id='mei'
  assert(!validateGame(bad))
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  const due=b.checkoutAt!
  for(const shop of [g,copy]){
    tick(shop,(due-shop.time+.001)/MINUTES_PER_SECOND)
    const lead=shop.orders.find(o=>o.id===a.id)!
    const next=shop.orders.find(o=>o.id===b.id)!
    assert.equal(lead.startedAt,next.paidAt)
    assert.equal(lead.assigned,'jo')
    assert.equal(next.status,'waiting')
    assert(atRegister(shop.orders.find(o=>o.id===c.id)!))
    assert.equal(heldPayments(shop),first.total+a.total+b.total)
    assert(validateGame(shop))
    tick(shop,(436-shop.time)/MINUTES_PER_SECOND)
    assert.equal(shop.today.served,4)
    assert.equal(shop.today.byEmployee!.jo,4)
    assert.equal(shop.today.checkouts?.jo,undefined)
    assert.equal(shop.today.lost,0)
    assert.equal(heldPayments(shop),0)
    assert(validateGame(shop))
  }
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(copy)))
})

test('a solo cashier saves a short-deadline guest from waiting through an entire round',()=>{
  const g=createGame(6)
  hire(g,'mei')
  openDay(g)
  for(let i=0;i<3;i++)arrive(g)
  const [,,a,b]=g.orders
  tick(g,18/MINUTES_PER_SECOND)
  assert.equal(a.till?.id,'mei')
  assert.equal(b.till?.id,'mei')
  assert.equal(b.paidAt,a.startedAt)
  assert.equal(b.startedAt,a.readyAt)
  assert(b.paidAt!<b.arrivedAt+b.patience)
  assert(b.startedAt>b.arrivedAt+b.patience)
  assert.equal(g.today.lost,0)
  assert(validateGame(g))
})

test('someone who paid and waited through a long mixed round keeps their place ahead of a new payment',()=>{
  const g=createGame(69)
  hire(g,'mei')
  openDay(g)
  for(let i=0;i<5;i++)arrive(g)
  assert.equal(g.orders.length,6)
  const [,round,waiting,later]=g.orders
  tick(g,18/MINUTES_PER_SECOND)
  assert.equal(round.startedAt,waiting.paidAt)
  assert(round.readyAt>waiting.paidAt!+3.5)
  assert.equal(waiting.startedAt,round.readyAt)
  assert.equal(later.startedAt,waiting.readyAt)
  assert.equal(g.today.lost,0)
  assert(validateGame(g))
})
