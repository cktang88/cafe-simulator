import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {arrive} from './customers'
import {
  chooseEvent,createGame,editProduct,forecast,hire,openDay,pricingImpact,tick,validateGame,
} from './index'

test('menu prices change traffic, with more weight on drinks and listed specials',()=>{
  const g=createGame()
  assert.equal(pricingImpact(g).index,1)
  const baseline=forecast(g,8)
  const latte=g.products.find(p=>p.id==='latte-hot')!
  assert.equal(editProduct(g,latte.id,{price:latte.suggested*1.4}),null)
  const ordinary=pricingImpact(g)
  assert(ordinary.index>1&&forecast(g,8)<baseline)
  assert.equal(editProduct(g,latte.id,{special:true}),null)
  assert(pricingImpact(g).traffic<ordinary.traffic)
  assert.equal(editProduct(g,latte.id,{enabled:false}),null)
  assert.equal(pricingImpact(g).index,1)
  assert.equal(editProduct(g,'mug',{price:25.2}),null)
  assert(pricingImpact(g).index<ordinary.index)
  g.products.find(p=>p.id==='mug')!.stock=0
  assert.equal(pricingImpact(g).index,1)
  for(const p of g.products)if(p.enabled)assert.equal(editProduct(g,p.id,{price:.5}),null)
  assert.equal(pricingImpact(g).traffic,1.22)
})

test('a cheap cookie cannot conceal a coffee board that is out of reach',()=>{
  const g=createGame(823)
  for(const p of g.products)if(p.temp)p.price=65
  for(let i=0;i<300;i++){
    arrive(g)
    const o=g.orders.shift()
    if(o)assert(!g.products.find(p=>p.id===o.items[0].productId)?.temp)
  }
  assert((g.today.lostByReason['High prices']??0)>215)
})

test('day runs preserve a tradeoff between ticket size and volume',()=>{
  function shifts(ratio:number) {
    let served=0,sales=0,lost=0
    for(let i=0;i<18;i++){
      const g=createGame(121+i*673)
      for(const p of g.products)if(p.enabled)assert.equal(editProduct(g,p.id,{price:p.price*ratio}),null)
      assert.equal(hire(g,'jo'),null)
      assert.equal(openDay(g),null)
      for(let step=0;step<15&&g.phase!=='report';step++){
        if(g.event)assert.equal(chooseEvent(g,1),null)
        tick(g,700)
      }
      assert.equal(g.phase,'report')
      assert(validateGame(g))
      served+=g.today.served
      sales+=g.today.sales
      lost+=g.today.lostByReason['High prices']??0
    }
    return {served,sales,average:sales/served,lost}
  }
  const value=shifts(.8),ordinary=shifts(1),premium=shifts(1.25)
  assert(value.served>ordinary.served)
  assert(ordinary.served>premium.served)
  assert(value.average<ordinary.average)
  assert(ordinary.average<premium.average)
  assert(premium.lost>ordinary.lost)
  assert(ordinary.sales>value.sales&&ordinary.sales>premium.sales)
})

test('the opening visitor respects their budget and can choose a fair alternative',()=>{
  const g=createGame(8)
  assert.equal(editProduct(g,'latte-hot',{price:99.99}),null)
  assert.equal(openDay(g),null)
  assert.equal(g.orders.length,1)
  assert.notEqual(g.orders[0].items[0].productId,'latte-hot')
  const expensive=createGame(8)
  for(const p of expensive.products)if(p.enabled)p.price=99.99
  assert.equal(openDay(expensive),null)
  assert.equal(expensive.orders.length,0)
  assert.equal(expensive.today.lostByReason['High prices'],1)
})
