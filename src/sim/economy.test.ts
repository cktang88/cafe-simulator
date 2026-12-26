import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {
  borrow,breakEven,closeDay,createGame,dismissOrder,editProduct,hire,nextDay,openDay,RENT,
  setBudget,setPar,startOrder,validateGame,type Game,
} from './index'
import {openingPlan,wasteNote} from './opening'

test('break-even ignores empty shelves and items priced beyond every guest’s budget',()=>{
  const g=createGame(121)
  assert.equal(hire(g,'jo'),null)
  const target=breakEven(g)
  assert(Number.isFinite(target))
  for(const p of g.products)if(!p.temp&&!p.stock)
    assert.equal(editProduct(g,p.id,{price:99.99,enabled:true}),null)
  assert.equal(breakEven(g),target)
  for(const p of g.products)if(p.enabled)
    assert.equal(editProduct(g,p.id,{price:99.99}),null)
  assert.equal(breakEven(g),Infinity)
  const latte=g.products.find(p=>p.id==='latte-hot')!
  assert.equal(editProduct(g,latte.id,{price:latte.suggested}),null)
  assert.equal(breakEven(g),Math.ceil((RENT+8*16)/(latte.price-latte.cost-.17*.59)))
  g.inventory.milk={qty:0,par:0,lots:[]}
  assert.equal(breakEven(g),Infinity)
})

test('a single rare gift cannot dominate the break-even estimate for a drink menu',()=>{
  const g=createGame()
  for(const p of g.products)p.enabled=p.id==='espresso-hot'
  const target=breakEven(g)
  assert.equal(editProduct(g,'mug',{enabled:true,special:true}),null)
  assert(breakEven(g)>=target*.8)
  g.products.find(p=>p.id==='mug')!.stock=0
  assert.equal(breakEven(g),target)
  g.decor.layout.fill(null)
  g.inventory.cups={qty:0,par:0,lots:[]}
  assert.equal(breakEven(g),Infinity)
})

function stop(g:Game){
  assert.equal(openDay(g),null)
  for(const order of [...g.orders])assert.equal(dismissOrder(g,order.id),null)
  assert.equal(closeDay(g),null)
}

test('closing budget includes the next morning, payroll, rent and interest exactly once',()=>{
  const g=createGame()
  assert.equal(hire(g,'jo'),null)
  assert.equal(setBudget(g,200),null)
  for(const id of ['beans','matcha','oat','chai','syrup','decaf'])
    assert.equal(setPar(g,id,g.inventory[id].qty*2),null)
  assert.equal(setPar(g,'cups',250),null)
  assert.equal(setPar(g,'sugar',3000),null)
  stop(g)
  const plan=openingPlan(g)
  assert.equal(plan.total,105.3)
  assert.equal(plan.fixed.total,180)
  assert.equal(plan.committed,285.3)
  assert.equal(plan.overBudget,85.3)
  assert.equal(plan.balance,g.money-105.3)
  const held=openingPlan(g,new Set(['pantry']))
  assert.equal(held.committed,180)
  assert.equal(held.overBudget,0)
  assert.equal(nextDay(g,new Set(['pantry'])),null)
  assert.equal(borrow(g,1000),null)
  assert.equal(setBudget(g,0),null)
  stop(g)
  const noLimit=openingPlan(g)
  assert.equal(noLimit.fixed.interest,1.5)
  assert.equal(noLimit.fixed.total,181.5)
  assert.equal(noLimit.overBudget,0)
})

test('closing advice distinguishes unsold pastries, expired ingredients and service losses',()=>{
  const g=createGame()
  stop(g)
  assert.match(wasteNote(g.today),/smaller bake/)
  assert.equal(nextDay(g),null)
  g.inventory.milk.lots[0].expires=g.day+1
  stop(g)
  assert.equal(g.today.wasteAtClose?.pantry,11.4)
  assert.match(wasteNote(g.today),/Expired ingredients.*stock targets/)
  assert.doesNotMatch(wasteNote(g.today),/bak/i)
  assert(validateGame(g))
  assert(!validateGame({...g,today:{...g.today,wasteAtClose:{pantry:11.41,bakery:0}}}))
  const old={...g.today,wasteAtClose:undefined}
  assert(validateGame({...g,today:old}))
  assert.equal(wasteNote(old),'Waste at cost · $11.40')
  const abort=createGame()
  for(const p of abort.products)if(!p.temp)p.stock=0
  assert.equal(openDay(abort),null)
  const ticket=abort.orders[0].id
  assert.equal(startOrder(abort,ticket),null)
  assert.equal(dismissOrder(abort,ticket),null)
  assert.equal(closeDay(abort),null)
  assert.match(wasteNote(abort.today),/^Service waste/)
  assert.doesNotMatch(wasteNote(abort.today),/bake|stock targets/)
})
