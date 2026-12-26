import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay,closeDay,nextDay,dismissOrder,setRefill,setPar,validateGame,type Game} from './index'
import {openingPlan} from './opening'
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
