import assert from 'node:assert/strict'
import test from 'node:test'
import {
  borrow,chooseEvent,closeDay,createGame,dismissOrder,editProduct,hire,nextDay,openDay,setBudget,
  tick,validateGame,
} from './index'
import {openingPlan,advanceMorning} from './opening'
import {cents} from './common'

function soldOut(){
  const g=createGame(321)
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p.id==='latte-hot'}),null)
  assert.equal(hire(g,'jo'),null)
  assert.equal(borrow(g,1000),null)
  assert.equal(setBudget(g,236),null)
  assert.equal(openDay(g),null)
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.ok(validateGame(g))
  assert.ok(g.today.stockMisses!.milk>=2)
  return g
}
const closed=soldOut()
const none=new Set<string>()

test('an extra pack is opt-in, charged once and never changes tomorrow’s standing target',()=>{
  const g=structuredClone(closed)
  const base=openingPlan(g)
  const plan=openingPlan(g,none,none,false,true)
  assert.deepEqual(g,closed)
  assert.ok(!base.accepted&&plan.accepted)
  assert.equal(plan.offer?.item.id,'milk')
  assert.equal(plan.offer?.misses,g.today.stockMisses!.milk)
  assert.equal(plan.fixed.interest,1.5)
  assert.equal(plan.total,cents(base.total+3.80))
  assert.equal(plan.overBudget,cents(base.committed+3.80-g.budget))
  assert.equal(plan.offer?.over,plan.overBudget)
  const normal=structuredClone(g)
  assert.equal(advanceMorning(normal,none,none,false),null)
  assert.equal(normal.money,base.balance)
  assert.equal(advanceMorning(g,none,none,false,plan.accepted),null)
  assert.equal(g.money,plan.balance)
  assert.equal(g.inventory.milk.qty,normal.inventory.milk.qty+2000)
  assert.equal(g.inventory.milk.par,normal.inventory.milk.par)
  assert.equal(g.today.supplies,cents(normal.today.supplies+3.80))
  assert.equal(g.seed,normal.seed)
  assert.ok(validateGame(g))
  assert.equal(openDay(g),null)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(openingPlan(g).offer,undefined)
  assert.equal(nextDay(g),null)
  assert.equal(g.today.supplies,0)
  assert.equal(g.inventory.milk.qty,normal.inventory.milk.qty+2000)
  assert.ok(validateGame(g))
})

test('a stale budget, insufficient cash after bills, or held pantry cannot charge an extra pack',()=>{
  const g=structuredClone(closed)
  const accepted=openingPlan(g,none,none,false,true).accepted!
  const held=new Set(['pantry'])
  assert.equal(openingPlan(g,held,none,false,true).offer,undefined)
  assert.ok(advanceMorning(g,held,none,false,accepted))
  assert.deepEqual(g,closed)
  g.budget=100
  assert.ok(advanceMorning(g,none,none,false,accepted))
  assert.equal(g.phase,'report')
  g.money=cents(openingPlan(g).committed+3.79)
  const saved=structuredClone(g)
  const blocked=openingPlan(g,none,none,false,true)
  assert.equal(blocked.offer?.cashGap,.01)
  assert.equal(blocked.accepted,undefined)
  assert.ok(advanceMorning(g,none,none,false,blocked.offer?.confirmation))
  assert.deepEqual(g,saved)
  g.money=cents(g.money+.01)
  const exact=openingPlan(g,none,none,false,true)
  assert.ok(exact.accepted)
  assert.equal(exact.balance,exact.fixed.total)
})

test('unused, heavily stocked or unlisted ingredients receive no top-up',()=>{
  for(const reason of ['never','held','retired','rare','surplus','toppedUp','skipped']){
    const g=structuredClone(closed)
    if(reason==='never')g.inventory.milk.par=0
    if(reason==='held')g.autoRestock=false
    if(reason==='retired')g.products.find(p=>p.id==='latte-hot')!.enabled=false
    if(reason==='rare')g.today.byProduct['latte-hot']=1
    if(reason==='surplus')g.inventory.milk.qty=g.inventory.milk.lots[0].qty=3000
    if(reason==='toppedUp')g.today.stockMisses!.milk=1
    if(reason==='skipped')g.money=0
    assert.equal(openingPlan(g).offer,undefined,reason)
  }
})
