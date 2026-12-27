import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay,closeDay,nextDay,dismissOrder,setRefill,setPar,validateGame,setHouse,startOrder,finishOrder,serveOrder,tick,MINUTES_PER_SECOND,type Game} from './index'
import {arrive} from './customers'
import {openingPlan} from './opening'
import {repeatCandidates} from './products'
const sku=(g:Game,base:string)=>g.products.find(p=>p.base===base)!
function close(g:Game){
  assert.equal(openDay(g),null)
  for(const order of [...g.orders])assert.equal(dismissOrder(g,order.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
}
function orders(){
  const g=createGame()
  assert.equal(setRefill(g,sku(g,'mug').id,100),null)
  for(const id of ['cookie','croissant'])assert.equal(setRefill(g,sku(g,id).id,4),null)
  return g
}
test('receipt includes wholesale, depleted ingredients and a correct cash balance',()=>{
  const g=orders()
  close(g)
  const saved=structuredClone(g)
  const plan=openingPlan(g)
  assert.deepEqual(g,saved)
  assert.equal(plan.total,672)
  assert.equal(plan.lines.find(l=>l.id===sku(g,'cookie').id)!.skipped,true)
  assert.ok(plan.issues.some(s=>/butter/i.test(s)))
  assert.equal(nextDay(g),null)
  assert.equal(g.money,plan.balance)
  assert.equal(sku(g,'mug').stock,100)
  assert.ok(validateGame(g))
})
test('holds recalculate dependent orders, persist no preference changes and respect maintenance',()=>{
  const g=orders()
  assert.equal(setPar(g,'beans',1500),null)
  g.equipment.espresso.condition=29
  close(g)
  const lines=openingPlan(g).lines
  assert.ok(lines.some(l=>l.id==='service'&&l.cost===28))
  assert.ok(lines.some(l=>l.id==='pantry'&&l.cost>0))
  const held=new Set(['pantry','service',sku(g,'mug').id,sku(g,'croissant').id])
  const preview=openingPlan(g,held)
  assert.equal(preview.total,0)
  assert.equal(preview.issues.length,0)
  assert.equal(nextDay(g,held),null)
  assert.equal(g.money,preview.balance)
  assert.equal(sku(g,'mug').refill,100)
  assert.equal(sku(g,'cookie').stock,24)
  assert.equal(sku(g,'croissant').stock,0)
  assert.equal(g.equipment.espresso.condition,29)
  assert.equal(g.autoService,true)
  assert.equal(g.autoRestock,true)
  assert.ok(validateGame(g))
})
test('manual stock orders never hide automatic retail orders or failed purchases',()=>{
  const g=orders()
  g.autoRestock=false
  close(g)
  assert.equal(openingPlan(g).total,672)
  g.money=20
  const next=openingPlan(g)
  assert.equal(next.total,0)
  assert.equal(next.balance,20)
  assert.ok(next.lines.find(l=>l.id===sku(g,'mug').id)?.skipped)
})

function sellOut(){
  const g=createGame(23)
  // A takeaway bake sale with a gift shelf. Sell through the real till
  // without depending on a specific full day’s mix of drinks and incidents.
  const drinks=g.products.filter(p=>p.temp&&p.enabled)
  for(const p of drinks)p.enabled=false
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  assert.equal(openDay(g),null)
  for(let i=0;i<120&&g.products.some(p=>p.enabled&&p.stock>0);i++){
    if(!g.orders.length)arrive(g)
    const o=g.orders[0]
    if(!o)continue
    assert.equal(startOrder(g,o.id),null)
    if(o.checkoutAt)tick(g,(o.checkoutAt-g.time)/MINUTES_PER_SECOND)
    assert.equal(finishOrder(g,o.id,1),null)
    assert.equal(serveOrder(g,o.id),null)
  }
  for(const p of drinks)p.enabled=true
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
  return g
}
test('closing repeats are opt-in, quoted before charging and persist past a one-day hold',()=>{
  const g=sellOut()
  const saved=structuredClone(g)
  const rows=repeatCandidates(g)
  assert.deepEqual(rows.map(r=>[r.id,r.sold,r.quantity,r.quote]),[
    ['croissant',6,6,0],['cookie',6,6,0],['mug',4,4,28],
  ])
  const repeats=new Set(['mug','croissant'])
  const usual=openingPlan(g)
  const plan=openingPlan(g,undefined,repeats)
  assert.deepEqual(g,saved)
  assert.equal(plan.total,usual.total+28)
  assert.equal(nextDay(saved),null)
  assert.equal(sku(saved,'croissant').stock,0)
  assert.equal(sku(saved,'mug').refill,0)
  assert.equal(nextDay(g,undefined,repeats),null)
  assert.equal(g.money,plan.balance)
  assert.equal(sku(g,'croissant').stock,6)
  assert.equal(sku(g,'cookie').stock,0)
  assert.equal(sku(g,'mug').stock,4)
  assert.equal(sku(g,'mug').refill,4)
  assert.ok(validateGame(g))
  close(g)
  assert.equal(nextDay(g,repeats),null)
  assert.equal(sku(g,'croissant').stock,0)
  assert.equal(sku(g,'croissant').refill,1)
  close(g)
  assert.equal(nextDay(g),null)
  assert.equal(sku(g,'croissant').stock,6)
  assert.equal(sku(g,'mug').stock,4)
  assert.ok(validateGame(g))
})
test('repeats protect existing settings and reject unprofitable, unlisted or slow-moving items',()=>{
  const g=sellOut()
  const mug=sku(g,'mug'),bake=sku(g,'cookie')
  sku(g,'croissant').refill=2
  g.today.byProduct.cookie=3
  mug.enabled=false
  assert.deepEqual(repeatCandidates(g),[])
  mug.enabled=true
  mug.price=mug.cost
  assert.deepEqual(repeatCandidates(g),[])
  mug.price=mug.suggested
  mug.stock=1
  assert.deepEqual(repeatCandidates(g),[])
  assert.equal(nextDay(g,undefined,new Set(['croissant','cookie','mug','espresso-hot'])),null)
  assert.equal(sku(g,'croissant').refill,2)
  assert.equal(bake.refill,0)
  assert.equal(mug.refill,0)
  assert.equal(sku(g,'espresso').refill,0)
})
test('morning shortages still appear before a new standing order is confirmed',()=>{
  const g=sellOut()
  g.money=0
  g.inventory.butter={...g.inventory.butter,qty:0,lots:[]}
  const repeats=new Set(['mug','croissant'])
  const plan=openingPlan(g,undefined,repeats)
  assert.equal(plan.total,0)
  for(const id of repeats)assert.ok(plan.lines.find(row=>row.id===id)?.skipped)
  assert.equal(nextDay(g,undefined,repeats),null)
  assert.equal(g.money,plan.balance)
  assert.equal(sku(g,'croissant').stock,0)
  assert.equal(sku(g,'mug').stock,0)
  assert.ok(validateGame(g))
})
