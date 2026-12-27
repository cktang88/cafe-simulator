import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeRight,remedies} from './remake'
import {atRegister,awaitingPickup,callAgain,collectAt,heldPayments,missed,missesCall} from './checkout'
import {quickConcern} from './cupCheck'
import {counterLine} from './dialogue'
import {arrive} from './customers'
import {cents} from './common'
import {registerMinutes,takeLine} from './barFlow'
import {hire,closeDay,createGame,defaultHouse,dismissOrder,MINUTES_PER_SECOND,openDay,
  serveOrder,startBatch,startOrder,takeOrders,tick,validateGame} from './index'

function line(crew:boolean|'solo'=false){
  const g=createGame(164)
  if(crew)hire(g,'jo')
  if(crew===true)hire(g,'mei')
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
  assert(awaitingPickup(g,o))
  const later=structuredClone(g)
  assert(validateGame(later))
  assert(collectAt(o)>g.time+8)
  callAgain(g,o)
  assert(!missed(g,o))
  assert(awaitingPickup(g,o))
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
  tick(later,(collectAt(later.orders[0])-later.time-.01)/MINUTES_PER_SECOND)
  assert(awaitingPickup(later,later.orders[0]))
  assert.equal(remedies(later,later.orders[0]),undefined)
  assert.match(makeRight(later,o.id,'credit')!,/come back/)
  assert.equal(later.today.served,0)
  tick(later,14)
  assert.equal(later.visits[o.customer].concern,'cool')
  assert.equal(later.visits[o.customer].remedy,'remake')
  assert.equal(later.today.sales,g.today.sales)
  assert.equal(later.today.served,1)
  assert(later.today.waste>0)
})

test('a cashier can greet the next party while the barista pulls the first shot',()=>{
  const g=line(true)
  const [first,second,third]=g.orders
  const cups=g.inventory.cups.qty,base=g.money
  tick(g,.44/MINUTES_PER_SECOND)
  assert.equal(g.orders[0].till,undefined)
  tick(g,.02/MINUTES_PER_SECOND)
  assert.equal(first.till?.start,first.arrivedAt+.45)
  assert.equal(first.till?.id,'mei')
  assert.equal(first.paid,undefined)
  assert.equal(first.assigned,null)
  assert.equal(g.inventory.cups.qty,cups)
  assert(validateGame(g))
  for(const patch of [{id:'jo'},{start:g.time+1},{id:'nobody'},{start:g.time-12}]){
    const bad=structuredClone(g)
    Object.assign(bad.orders[0].till!,patch)
    assert(!validateGame(bad))
  }
  const copy=JSON.parse(JSON.stringify(g))
  tick(g,(first.checkoutAt!-g.time+.24)/MINUTES_PER_SECOND)
  assert.equal(first.paid,first.total)
  assert.equal(first.assigned,'jo')
  assert.equal(second.till?.id,'mei')
  assert.equal(second.till?.start,first.paidAt)
  assert.equal(second.paid,undefined)
  assert.equal(g.inventory.cups.qty,cups-1)
  assert.equal(g.today.served,0)
  assert(validateGame(g))
  const bad=structuredClone(g)
  bad.orders[2].checkoutAt=second.checkoutAt
  bad.orders[2].till=second.till
  assert(!validateGame(bad))
  tick(g,(second.checkoutAt!-g.time+.02)/MINUTES_PER_SECOND)
  assert.equal(second.status,'waiting')
  assert.equal(second.paid,second.total)
  assert.equal(third.till?.id,'mei')
  assert.equal(g.inventory.cups.qty,cups-1)
  assert(validateGame(g))
  for(const shop of [g,copy])tick(shop,(440-shop.time)/MINUTES_PER_SECOND)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(copy)))
  assert.equal(g.today.served,4)
  assert.equal(g.inventory.cups.qty,cups-4)
  assert.equal(g.today.sales,12)
  assert.equal(g.money,base+12)
  assert.equal(g.today.tips,0)
  assert.equal((g.today.byEmployee!.jo??0)+(g.today.byEmployee!.mei??0),4)
  assert.equal(g.today.checkouts?.mei,g.today.byEmployee!.jo)
  assert(g.today.staffTips!.mei>0&&g.today.staffTips!.jo>0)
  assert(g.visits[first.customer].hosts?.mei)
  assert(validateGame(g))
  assert(!validateGame({...g,today:{...g.today,checkouts:{mei:5}}}))
})

test('the team calls a name and starts another check before collection, even on reload',()=>{
  const g=line('solo')
  const [first,second]=g.orders
  tick(g,1.5)
  assert.equal(first.assigned,'jo')
  tick(g,(first.readyAt-g.time+.01)/MINUTES_PER_SECOND)
  assert.equal(first.status,'ready')
  assert.equal(g.today.served,0)
  assert.equal(second.status,'making')
  assert.equal(second.assigned,'jo')
  assert.equal(second.startedAt,first.readyAt)
  assert.equal(heldPayments(g),first.total+second.total)
  const resume=JSON.parse(JSON.stringify(g))
  assert(validateGame(resume))
  for(const shop of [g,resume]){
    tick(shop,(collectAt(first)-shop.time+.001)/MINUTES_PER_SECOND)
    assert.equal(shop.today.served,1)
    assert.equal(shop.staff[0].served,1)
    assert.equal(shop.today.sales,first.total)
    assert.equal(shop.orders[0].customer,second.customer)
    assert(validateGame(shop))
  }
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(resume)))
})

test('rapid quick prep keeps one terminal and honours the owner’s claim on delayed work',()=>{
  const g=line('solo'),[a,b,c]=g.orders
  for(const o of [a,b,c])assert.equal(startOrder(g,o.id),null)
  assert.equal(a.paidAt,g.time)
  assert.equal(b.checkoutAt,g.tillFreeAt)
  assert(b.ownerPrep&&c.ownerPrep)
  assert(!b.paid&&!c.paid&&b.checkoutAt!<c.checkoutAt!)
  const saved=JSON.parse(JSON.stringify(g))
  assert(validateGame(saved))
  for(const tillFreeAt of [g.time+6,g.time-5,Infinity,'420'])assert(!validateGame({...saved,tillFreeAt}))
  assert(!validateGame({...saved,orders:[{...a,ownerPrep:true},...saved.orders.slice(1)]}))
  tick(saved,(c.checkoutAt!-g.time+.001)/MINUTES_PER_SECOND)
  for(const q of saved.orders.slice(0,3)){
    assert.equal(q.assigned,'player')
    assert.equal(q.ownerPrep,undefined)
    assert.equal(q.paid,q.total)
  }
  assert(validateGame(saved))
})

test('removing the last receipt does not reset the payment terminal on reload',()=>{
  const g=line(),[a,b]=g.orders
  assert.equal(startOrder(g,a.id),null)
  const until=g.tillFreeAt
  assert(until&&until>g.time)
  assert.equal(dismissOrder(g,a.id),null)
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  assert.equal(takeOrders(copy,b.id),null)
  assert.equal(copy.orders[0].checkoutAt,until)
  assert.equal(heldPayments(copy),0)
  assert(validateGame(copy))
})

test('taking the line dispatches paid work to the bar while a batch keeps its lead',()=>{
  for(const mode of ['line','batch','quick']){
    const g=line(true),[o,b,c]=g.orders
    if(mode==='line'){
      assert.equal(takeOrders(g,o.id),null)
      assert.equal(o.assigned,'jo')
      assert.equal(b.paid,undefined)
      assert.equal(c.assigned,null)
    }else if(mode==='batch'){
      assert.equal(startBatch(g,o.id),null)
      assert(o.ownerPrep)
      assert(validateGame(g))
      tick(g,(o.batchAt!-g.time+.001)/MINUTES_PER_SECOND)
      assert.equal(o.assigned,'player')
      assert.deepEqual(new Set([b.assigned,c.assigned]),new Set(['jo','mei']))
    }else{
      assert.equal(startOrder(g,o.id),null)
      assert.equal(o.assigned,'player')
    }
    assert(validateGame(g))
  }
})

test('a faster cashier cannot pull a later walk-in ahead of the opening lesson',()=>{
  const g=createGame(164)
  hire(g,'jo')
  hire(g,'mei')
  openDay(g)
  arrive(g)
  const [first,second]=g.orders
  tick(g,1)
  assert(g.orders.every(o=>atRegister(o)))
  tick(g,.55)
  assert.equal(first.till?.id,'mei')
  assert(atRegister(second))
  tick(g,(first.checkoutAt!-g.time+.01)/MINUTES_PER_SECOND)
  assert.equal(first.assigned,'jo')
  assert.equal(second.till?.id,'mei')
  assert.equal(second.till?.start,first.paidAt)
  assert(validateGame(g))
})


test('the terminal keeps its real payment cadence when the clock speeds up',()=>{
  const g=line(),[a,b,c]=g.orders
  assert.equal(takeOrders(g,a.id),null)
  assert.equal(a.paidAt,g.time)
  assert.equal(b.checkoutAt,g.time+.47)
  assert.equal(c.checkoutAt,b.checkoutAt!+.47)
  const saved=JSON.parse(JSON.stringify(g))
  assert(validateGame(saved))
  tick(saved,(c.checkoutAt!-g.time+.0001)/MINUTES_PER_SECOND)
  assert.equal(saved.orders[2].paidAt,c.checkoutAt)
  assert.equal(saved.orders[3].paidAt,undefined)
  assert(validateGame(saved))
})

test('the owner acknowledges a line while steaming and finishes the pour before the next tap',()=>{
  const g=createGame(2026)
  assert.equal(openDay(g),null)
  tick(g,20)
  const [lead,next]=g.orders
  assert.equal(startOrder(g,lead.id),null)
  const steam=lead.bar!.find(j=>j.tool==='steam')!
  assert(steam)
  tick(g,(steam.from-g.time+.1)/MINUTES_PER_SECOND)
  assert.equal(takeOrders(g,next.id),null)
  assert(!atRegister(next))
  assert(next.checkoutAt!>steam.to)
  const saved=JSON.parse(JSON.stringify(g))
  assert(validateGame(saved))
  const to=next.checkoutAt!,from=to-registerMinutes(next)
  assert(lead.bar!.filter(j=>['finish','steam'].includes(j.tool)).every(j=>j.to<=from+1e-7||j.from>=to))
  for(const copy of [g,saved]){
    tick(copy,(to-copy.time+.00001)/MINUTES_PER_SECOND)
    assert.equal(copy.orders.find(o=>o.id===next.id)?.paidAt,to)
    assert(validateGame(copy))
  }
})

test('a planned owner readback reserves free hands while a new ticket is being scheduled',()=>{
  const g=line()
  const payments=[...g.orders]
  assert.equal(takeOrders(g,payments[0].id),null)
  const times=payments.slice(1).map(o=>({from:o.checkoutAt!-registerMinutes(o),to:o.checkoutAt!}))
  const seen=new Set<string>()
  while(g.time<times.at(-1)!.to+.001){
    for(const o of g.orders){
      if(!o.bar||seen.has(o.id))continue
      seen.add(o.id)
      for(const j of o.bar.filter(j=>['grind','finish'].includes(j.tool))){
        for(const t of times)assert(j.from>=t.to||j.to<=t.from+1e-7)
      }
    }
    tick(g,.05/MINUTES_PER_SECOND)
  }
  assert(seen.size>=2)
  assert(validateGame(g))
})
