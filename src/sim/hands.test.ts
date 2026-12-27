import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bookGroup,bookPickup} from './customers'
import {collectAt} from './checkout'
import {preparation} from './preparation'
import {createGame,finishLead,finishOrder,openDay,serveOrder,startOrder,tick,validateGame,MINUTES_PER_SECOND} from './index'

for(const [seed,collected] of [[0,true],[1,false]] as const)
test('one drink can finish '+(collected?'after':'before')+' another party collects while the rest of a round stays on the clock',()=>{
  const g=createGame(seed)
  openDay(g)
  const first=g.orders[0]
  assert.equal(startOrder(g,first.id),null)
  assert(bookPickup(g,'matcha'))
  const o=g.orders[1]
  assert.equal(startOrder(g,o.id),null)
  assert(o.checkoutAt)
  tick(g,(o.checkoutAt-g.time)/MINUTES_PER_SECOND)
  const p=g.products.find(p=>p.id===o.items[0].productId)!
  const measurements=preparation(p,o).map(s=>s.target)
  const beginning=g.time,stock=structuredClone(g.inventory)
  assert.equal(finishLead(g,o.id,1,measurements),null)
  assert.ok(g.time>beginning+2&&g.time<o.readyAt)
  assert.equal(first.status,'ready')
  assert.equal(o.status,'making')
  assert.equal(o.precision,1)
  assert.ok(finishLead(g,o.id,1,measurements))
  assert.ok(serveOrder(g,o.id))
  assert.equal(g.time>=collectAt(first),collected)
  assert.equal(g.orders.includes(first),!collected)
  assert.equal(g.today.sales,collected?first.total:0)
  const after:typeof g=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(after))
  tick(after,(o.readyAt-after.time+.001)/MINUTES_PER_SECOND)
  assert.equal(after.orders.find(q=>q.id===o.id)!.status,'ready')
  assert.equal(after.today.sales,first.total)
  const priorTips=after.today.tips
  assert.deepEqual(stock,after.inventory)
  assert.equal(serveOrder(after,o.id),null)
  assert.equal(after.today.served,2)
  assert.equal(after.today.sales,o.total+first.total)
  assert.equal(after.today.byProduct[p.id],3)
  assert.ok(after.today.tips-priorTips<=o.total*.2+p.price*.1+.01)
  assert.ok(validateGame(after))
})

test('three wrapped shirts earn no drink gratuity and the wrapping takes time',()=>{
  const g=createGame(50)
  const p=g.products.find(p=>p.id==='shirt')!
  p.enabled=true
  p.stock=3
  openDay(g)
  assert(bookGroup(g,p,'Office run','Three shirts, please.'))
  const o=g.orders[1]
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.ok(g.time>o.startedAt)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(g.today.tips,0)
  assert.equal(g.today.sales,3*p.price)
  assert.ok(validateGame(g))
})

test('a decision during prep can pause a scored drink without rerolling it or losing the save',()=>{
  const g=createGame(0)
  openDay(g)
  g.nextIncident=g.time+1
  const o=g.orders[0]
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishLead(g,o.id,.49),null)
  assert.equal(g.time,421)
  assert.ok(g.event)
  assert.equal(o.status,'making')
  assert.equal(o.precision,.49)
  assert.ok(finishLead(g,o.id,1))
  assert.ok(validateGame(g))
})
