import assert from 'node:assert/strict'
import {test} from 'node:test'
import {collectAt} from './checkout'
import {barBatch,barBlocker,barStage,espressoHeads,pouring} from './barFlow'
import {arrive,bookGroup} from './customers'
import {defaultHouse,closeDay,createGame,openDay,serveOrder,startBatch,startOrder,validateGame,hire,schedule,tick,MINUTES_PER_SECOND} from './index'
import {processOrders} from './service'
import type {Game,Order} from './types'

function counter(heads=1){
  const g=createGame(164) // Three normal espressos, followed by one decaf.
  g.equipment.espresso.level=heads-1
  openDay(g)
  g.orders=[]
  g.house={...defaultHouse,service:'takeaway'}
  delete g.approaching
  for(const p of g.products){p.enabled=p.id==='espresso-hot';p.special=false}
  for(let i=0;i<4;i++)arrive(g)
  assert.equal(g.orders.length,4)
  assert.ok(g.orders.every(o=>o.party===1))
  assert.ok(validateGame(g))
  return g
}
function saved(g:Game):Game{
  const copy=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(copy))
  return copy
}
const extraction=(o:Order)=>o.bar!.find(j=>j.tool==='group')!

test('one, two and three groups have real, stable limits including while paused or reloaded',()=>{
  for(const heads of [1,2,3]){
    const g=counter(heads),[a,b,c,d]=g.orders
    assert.equal(espressoHeads(g),heads)
    const before=saved(g)
    assert.deepEqual(barBatch(g,b),[a,b,c])
    assert.deepEqual(saved(g),before)
    assert.equal(startBatch(g,a.id),null)
    assert(a.batchAt&&a.batchAt>g.time)
    tick(g,(a.batchAt-g.time+1e-7)/MINUTES_PER_SECOND)
    assert.equal(g.orders.filter(q=>q.status==='making').length,3)
    assert.equal(g.inventory.beans.qty,before.inventory.beans.qty-54)
    assert.equal(g.inventory.decaf.qty,before.inventory.decaf.qty)
    assert.equal(g.inventory.cups.qty,before.inventory.cups.qty-3)
    assert.equal(g.today.sales,0)
    const loaded=saved(g)
    for(const ticket of [a,b,c]){
      const grind=ticket.bar!.find(j=>j.tool==='grind')!
      const shot=extraction(ticket)
      assert(grind.to<=shot.from&&shot.from-grind.to<=.14+1e-8,
        'the basket can wait for the rinse, never for another extraction')
    }
    assert.strictEqual(barBlocker(g,d),a)
    assert.ok(startOrder(g,d.id))
    assert.ok(startBatch(g,d.id))
    assert.deepEqual(saved(g),loaded)
    const overlap=[.64,.57,.51][heads-1]
    tick(g,overlap/MINUTES_PER_SECOND)
    assert.deepEqual(pouring(g),[a,b,c].slice(0,heads))
    assert.equal(barStage(g,a),'Group 1')
    assert.deepEqual(pouring(saved(g)).map(o=>o?.id),pouring(g).map(o=>o?.id))
    if(heads===3)for(const ticket of [a,b,c]){
      const job=extraction(ticket)
      const fraction=(g.time-job.from)/(job.to-job.from)
      assert(fraction>.115&&fraction<.913)
      assert(Math.abs((job.to-job.from)*60-28)<1e-6)
    }
    tick(g,(extraction(a).to-g.time+.01)/MINUTES_PER_SECOND)
    assert.equal(pouring(g)[0],null)
    assert.equal(barStage(g,a),'Finishing')
    assert.deepEqual([extraction(a),extraction(b),extraction(c)].map(j=>j.lane),[0,1%heads,2%heads])
    tick(g,(a.readyAt-g.time+.001)/MINUTES_PER_SECOND)
    assert.equal(a.status,'ready')
    assert.equal(startOrder(g,d.id),null)
    if(d.checkoutAt)tick(g,(d.checkoutAt-g.time)/MINUTES_PER_SECOND)
    assert.equal(g.inventory.decaf.qty,before.inventory.decaf.qty-18)
    assert.equal(g.inventory.beans.qty,before.inventory.beans.qty-54)
    assert.equal(closeDay(g),null)
    tick(g,(Math.max(...g.orders.map(o=>o.readyAt))-g.time+.001)/MINUTES_PER_SECOND)
    saved(g)
    for(const order of [d,b,a,c])assert.equal(serveOrder(g,order.id),null)
    assert.equal(g.today.served,4)
    assert.equal(g.today.sales,12)
    assert.equal(g.today.dining?.cups,4)
    tick(g,1)
    assert.equal(g.phase,'report')
    saved(g)
  }
})

test('the grinder, group, purge interval and service team are shared across all tickets',()=>{
  const g=counter(),[a,b,c,d]=g.orders
  g.phase='planning'
  assert.equal(hire(g,'jo'),null)
  assert.equal(hire(g,'mei'),null)
  // Staff the bar with two baristas. The cashier-specific transfer
  // is covered separately in checkout.test.ts.
  assert.equal(schedule(g,'mei',7,15,'barista'),null)
  g.phase='open'
  g.time+=2.25
  assert.equal(startOrder(g,a.id),null)
  const jobs=[extraction(a)]
  processOrders(g)
  assert.equal(b.assigned,null)
  tick(g,(g.tillFreeAt!-g.time)/MINUTES_PER_SECOND)
  jobs.push(extraction(b))
  assert.equal(c.assigned,null)
  tick(g,(g.tillFreeAt!-g.time)/MINUTES_PER_SECOND)
  jobs.push(extraction(c))
  assert.ok(b.assigned&&c.assigned&&b.assigned!==c.assigned&&b.assigned!=='player'&&c.assigned!=='player')
  assert.deepEqual(barBatch(g,d),[d])
  assert.equal(startOrder(g,d.id),null)
  tick(g,(d.checkoutAt!-g.time)/MINUTES_PER_SECOND)
  jobs.push(extraction(d))
  for(const [i,j] of jobs.entries()){
    if(i)assert.ok(j.from>=jobs[i-1].to+.14)
    assert.ok(j.to<=[a,b,c,d][i].readyAt)
  }
  const loaded=saved(g)
  tick(loaded,(Math.max(...loaded.orders.map(o=>o.readyAt))-loaded.time+.001)/MINUTES_PER_SECOND)
  assert(loaded.orders.every(q=>q.status==='ready'))
  assert.equal(loaded.today.served+loaded.orders.length,4)
  saved(loaded)
  const last=Math.max(...loaded.orders.map(collectAt))
  tick(loaded,(last-loaded.time+.001)/MINUTES_PER_SECOND)
  assert.equal(loaded.today.served,4)
  assert.equal(loaded.orders.length,0)
  assert.equal(loaded.today.byEmployee?.jo,1)
  assert.equal(loaded.today.byEmployee?.mei,1)
  saved(loaded)
})

test('damaged jobs cannot create phantom groups, overlapping tools, spurious work or a second brew',()=>{
  const original=counter(2)
  assert.equal(startBatch(original,original.orders[0].id),null)
  tick(original,(original.orders[0].batchAt!-original.time+1e-7)/MINUTES_PER_SECOND)
  for(const corrupt of [
    (o:Order)=>extraction(o).lane=1,
    (o:Order)=>extraction(o).lane=2,
    (o:Order)=>extraction(o).from=0,
    (o:Order)=>extraction(o).to+=.01,
    (o:Order)=>extraction(o).cup=4,
    (o:Order)=>o.bar!.push(extraction(o)),
    (o:Order)=>o.bar!.pop(),
  ]){
    const g=saved(original)
    corrupt(g.orders[0])
    assert.ok(!validateGame(g))
  }
  const legacy=counter()
  assert.equal(startOrder(legacy,legacy.orders[0].id),null)
  delete legacy.orders[0].bar
  saved(legacy)
  assert.equal(startOrder(legacy,legacy.orders[1].id),null)
  tick(legacy,(legacy.tillFreeAt!-legacy.time)/MINUTES_PER_SECOND)
  saved(legacy)
  delete legacy.orders[1].bar
  assert.ok(!validateGame(legacy))
})

test('a passed check is not grabbed from the team by an owner batch',()=>{
  const g=counter()
  const [a,b,c,d]=g.orders
  b.passed=true
  assert.deepEqual(barBatch(g,a),[a,c,d])
  assert.equal(startBatch(g,a.id),null)
  assert.equal(b.assigned,null)
  assert.equal(b.status,'waiting')
  saved(g)
})

test('a red eye reserves a full pour-over and a separate espresso extraction',()=>{
  const g=createGame(112)
  openDay(g)
  const p=g.products.find(p=>p.id==='filter-hot')!
  p.enabled=true
  assert(bookGroup(g,p,'Office run','Three red eyes, please.'))
  const order=g.orders.at(-1)!
  order.modifier='Extra shot'
  order.total+=order.party
  order.ingredients.beans+=9*order.party
  const beans=g.inventory.beans.qty
  assert.equal(startOrder(g,order.id),null)
  assert.equal(beans-g.inventory.beans.qty,75)
  const jobs=order.bar!
  for(let cup=0;cup<3;cup++){
    const work=jobs.filter(j=>j.cup===cup)
    assert.deepEqual(work.map(j=>j.tool),['grind','filter','grind','group','finish'])
    assert(work[1].to-work[1].from>=2.39)
    assert(work[3].to-work[3].from>=.46)
    assert(work[1].to<=work[2].from)
  }
  saved(g)
})
