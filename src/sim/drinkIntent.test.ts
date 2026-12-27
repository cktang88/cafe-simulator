import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,designProduct,editProduct} from './index'
import {arrive} from './customers'
import {drinkIntent} from './drinkIntent'
import {lineRequest,upcharge} from './round'
import type {Game} from './types'

function sample(ids:string[],hour:number,weather:Game['weather'],sold=0){
  const g=createGame()
  for(const p of g.products){
    assert.equal(editProduct(g,p.id,{enabled:ids.includes(p.id),special:false}),null)
    if(p.enabled)p.sold=sold
  }
  if(ids.length===1)assert.equal(editProduct(g,ids[0],{special:true}),null)
  g.weather=weather
  g.time=hour*60
  let orders=0,commuters=0
  for(let i=1;i<=400;i++){
    // Same first draw in every scenario, independent of the previous sale.
    g.seed=17371*i
    g.day=1+i%5
    arrive(g)
    const order=g.orders.pop()
    if(!order)continue
    if(order.persona==='Commuter')commuters++
    orders++
  }
  return {orders,commuters,losses:g.today.lostByReason}
}

test('an affordable coffee board wins a cold morning over a lemonade stand',()=>{
  const morning=sample(['lemonade-iced'],8,'Cold')
  const coffee=sample(['espresso-hot'],8,'Cold')
  const both=sample(['latte-hot','latte-iced','matcha-hot','chai-hot','lemonade-iced'],8,'Cold')
  const summer=sample(['lemonade-iced'],14,'Heat')
  const regulars=sample(['lemonade-iced'],14,'Heat',150)
  assert.ok(coffee.orders>250&&coffee.orders>morning.orders*2)
  assert.ok(coffee.commuters>morning.commuters*3)
  assert.ok(morning.losses['No drinks']>150)
  assert.equal(morning.losses['High prices'],undefined)
  assert.ok(both.orders>coffee.orders&&both.orders>350)
  assert.ok(summer.orders>morning.orders+75)
  assert.ok(regulars.orders>summer.orders+5)
})

test('even at list price, a luxury drink reaches fewer people than an everyday cup',()=>{
  const g=createGame(836)
  const base=g.products.find(p=>p.id==='smoothie-iced')!
  const recipe=designProduct({...base,flavor:'matcha',topping:'nuts'})
  Object.assign(base,recipe,{price:recipe.suggested,id:base.id})
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p===base,special:p===base}),null)
  for(let i=0;i<500;i++){
    g.day=1+i%5
    arrive(g)
    g.orders=[]
  }
  assert.equal(base.price,8.25)
  assert.ok(g.today.lostByReason['High prices']>250)
  assert.ok(g.today.lost<490,'a signature drink still has some customers')
})

test('milk and extra shots must fit a drink allowance, with room for a shared pastry and one gift',()=>{
  const g=createGame(162)
  let gifts=0,food=0,premium=0
  // Per-visit budgets use the upper edge of each role’s price tolerance here.
  const upper:Record<string,number>={Student:1.01,Foodie:1.45,Commuter:1.21,Neighbor:1.12,
    'Office run':1.24,'Shift worker':1.15,Cyclist:1.2,Visitor:1.38,Family:1.14,Freelancer:1.23}
  for(let i=0;i<480;i++){
    g.day=1+i%5
    arrive(g)
    const o=g.orders.pop()
    if(!o)continue
    const limit=drinkIntent(g,o.customer,o.persona,upper[o.persona]*1.23)
    if(limit.aim==='Caffeine')assert.notEqual(lineRequest(o,0),'Decaf')
    let spend=0,retail=0
    for(const [line,item] of o.items.entries()){
      const product=g.products.find(p=>p.id===item.productId)!
      const extra=upcharge(lineRequest(o,line))
      if(product.temp)assert.ok(item.price+extra<=limit.drink)
      if(product.category==='bakery')food++
      if(product.category==='merch'){retail+=item.price*item.qty;gifts++}
      else spend+=(item.price+extra)*item.qty
      if(extra)premium++
    }
    assert.equal(o.total,spend+retail)
    assert.ok(spend<=limit.meal*o.party&&retail<=limit.gift)
  }
  assert.ok(gifts&&food&&premium)
})
