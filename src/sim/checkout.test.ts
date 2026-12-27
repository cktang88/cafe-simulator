import {test} from 'node:test'
import assert from 'node:assert/strict'
import {atRegister,callAgain,collectAt,heldPayments,missed,missesCall} from './checkout'
import {quickConcern} from './cupCheck'
import {counterLine} from './dialogue'
import {arrive} from './customers'
import {cents} from './common'
import {takeLine} from './barFlow'
import {closeDay,createGame,defaultHouse,dismissOrder,MINUTES_PER_SECOND,openDay,
  serveOrder,startBatch,startOrder,takeOrders,tick,validateGame} from './index'

function line(){
  const g=createGame(164)
  openDay(g)
  g.orders=[]
  g.house={...defaultHouse,service:'takeaway'}
  delete g.approaching
  for(const p of g.products){p.enabled=p.id==='espresso-hot';p.special=false}
  for(let i=0;i<4;i++)arrive(g)
  assert.equal(g.orders.length,4)
  assert(validateGame(g))
  return g
}

test('cashier takes four payments with one head, reserves the last drink, collects all after close',()=>{
  const g=line(),[first,,,last]=g.orders
  const before=g.money,cups=g.inventory.cups.qty,orders=[...g.orders]
  for(const o of orders)o.patience=1
  assert.deepEqual(takeLine(g,first),orders)
  assert.equal(takeOrders(g,first.id),null)
  assert.equal(heldPayments(g),3)
  assert.equal(g.orders.filter(atRegister).length,0)
  assert.equal(g.orders.filter(o=>o.status==='making').length,1)
  assert.equal(last.status,'waiting')
  assert.equal(last.paidAt,undefined)
  assert.equal(g.inventory.cups.qty,cups-1)
  assert.ok(orders[1].checkoutAt!<orders[2].checkoutAt!&&orders[2].checkoutAt!<last.checkoutAt!)
  assert.equal(validateGame({...g,orders:[first,{...orders[1],checkoutAt:0},...g.orders.slice(2)]}),false)
  assert.equal(g.money,before)
  const paid=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(paid))
  assert.ok(takeOrders(g,last.id))
  assert.ok(startOrder(g,last.id))
  assert.deepEqual(g,paid)
  assert.equal(closeDay(g),null)
  const until=last.checkoutAt!
  tick(g,(until-g.time+.0001)/MINUTES_PER_SECOND)
  assert.equal(last.paidAt,until)
  assert.equal(validateGame(g),true)
  tick(g,100)
  assert.equal(g.phase,'report')
  assert.equal(g.inventory.cups.qty,cups-4)
  assert.equal(g.today.sales,12)
  assert.equal(g.today.lost,0)
  assert.equal(g.today.served,4)
  assert.equal(heldPayments(g),0)
  assert.ok(serveOrder(g,first.id))
  assert.equal(g.today.sales,12)
  assert(validateGame(g))
})

test('full bar still takes payment, refunds before prep and leaves stock on the shelf',()=>{
  const g=line(),[a,,,last]=g.orders
  assert.equal(startBatch(g,a.id),null)
  assert.equal(heldPayments(g),3)
  const checkout=a.batchAt!
  const copy=structuredClone(g)
  tick(g,(checkout-g.time+.0001)/MINUTES_PER_SECOND)
  tick(copy,(checkout-copy.time+.0001)/MINUTES_PER_SECOND)
  assert.deepEqual(g,copy)
  assert.ok(g.orders.slice(0,3).every(o=>o.startedAt===checkout))
  assert.deepEqual(takeLine(g,last),[last])
  assert.equal(takeOrders(g,last.id),null)
  assert(last.checkoutAt)
  tick(g,(last.checkoutAt-g.time+.0001)/MINUTES_PER_SECOND)
  assert.equal(heldPayments(g),12)
  const stock=structuredClone(g.inventory)
  assert.equal(dismissOrder(g,last.id),null)
  assert.equal(heldPayments(g),9)
  assert.equal(g.today.waste,0)
  assert.deepEqual(stock,g.inventory)
  assert.match(g.log[0].text,/Refunded/)
  assert(validateGame(g))
})

test('an unpaid guest may leave the line, the same guest paid stays for a slow order',()=>{
  const g=createGame(5)
  openDay(g)
  const o=g.orders[0]
  o.patience=1
  const unpaid=structuredClone(g)
  tick(unpaid,1)
  assert.equal(unpaid.today.lost,1)
  assert.equal(unpaid.orders.length,0)
  assert.equal(startOrder(g,o.id),null)
  tick(g,(collectAt(o)-g.time-.001)/MINUTES_PER_SECOND)
  assert.equal(o.status,'ready')
  assert.equal(g.today.served,0)
  const old=structuredClone(g)
  delete old.orders[0].paidAt
  assert.equal(validateGame(old),false)
  delete old.orders[0].paid
  assert(validateGame(old))
  for(const shop of [old,g]){
    const before=shop.money
    tick(shop,.01)
    assert.equal(shop.today.lost,0)
    assert.equal(shop.orders.length,0)
    assert.equal(shop.today.sales,o.total)
    assert.equal(shop.money,cents(before+o.total+shop.today.tips))
    assert(validateGame(shop))
  }
})

test('a second call gets the right visitor off the phone before a short espresso cools',()=>{
  const g=line()
  g.orders.splice(1)
  const o=g.orders[0],p=g.products.find(p=>p.id===o.items[0].productId)!
  o.activity='phone'
  g.weather='Cold'
  // Find a naturally distracted visitor, without forcing a stale cup.
  for(let i=0;i<1000;i++){
    o.id='order-'+ ++g.sequence
    if(missesCall(g,o,0)&&!quickConcern(g,o,p,true)&&collectAt({...o,missedCall:true})>12)break
  }
  assert.equal(startOrder(g,o.id),null)
  tick(g,(o.readyAt-g.time+3.2)/MINUTES_PER_SECOND)
  assert(missed(g,o))
  const later=structuredClone(g)
  assert(validateGame(later))
  assert(collectAt(o)>g.time+8)
  callAgain(g,o)
  assert(!missed(g,o))
  assert.match(counterLine(g,o),/phone/)
  const when=o.calledBackAt
  tick(g,.1)
  callAgain(g,o)
  assert.equal(o.calledBackAt,when)
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  assert(!validateGame({...g,orders:[{...o,calledBackAt:g.time+.01}]}))
  assert(!validateGame({...g,orders:[{...o,missedCall:undefined}]}))
  tick(g,1)
  assert.equal(g.today.served,1)
  assert.equal(g.visits[o.customer].concern,undefined)
  assert.equal(g.today.waste,0)
  tick(later,14)
  assert.equal(later.visits[o.customer].concern,'cool')
  assert.equal(later.visits[o.customer].remedy,'remake')
  assert.equal(later.today.sales,g.today.sales)
  assert.equal(later.today.served,1)
  assert(later.today.waste>0)
})
