import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,editProduct,setPar,restock,restockQuote,buyStock,setHouse,validateGame,openDay} from './index'
import {ledger} from './common'
import {stockAdvice,setSuggestedPar} from './parAdvice'
import type {Game} from './types'

function morning(){
  const g=createGame(12)
  g.day=4
  g.today=ledger(g.day)
  g.history=[1,2,3].map(day=>{
    const l=ledger(day)
    l.stockFlow!.used={milk:5900,cups:100}
    l.lost=6
    l.lostByReason={'Sold out':4,'No cups':2}
    l.stockMisses={milk:4,cups:2}
    return l
  })
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=3
  for(const p of g.products)if(p.category==='bakery')p.stock=0
  assert.ok(validateGame(g))
  return g
}
const suggestion=(g:Game,id:string)=>stockAdvice(g).find(r=>r.item.id===id)

test('genuine repeat shortages offer a single extra pack with no order until refilling',()=>{
  const g=morning()
  const original=structuredClone(g)
  const milk=suggestion(g,'milk')!
  assert.equal(milk.target,8000)
  assert.equal(milk.hits,12)
  assert.equal(milk.increase,3.8)
  assert.deepEqual(g,original)
  assert.equal(setSuggestedPar(g,'milk',milk.key),null)
  assert.equal(g.inventory.milk.par,8000)
  assert.equal(g.money,original.money)
  assert.equal(g.today.supplies,0)
  assert.equal(g.inventory.milk.qty,6000)
  assert.deepEqual(g.inventory.milk.lots,original.inventory.milk.lots)
  assert.equal(restockQuote(g),3.8)
  assert.equal(suggestion(g,'milk'),undefined)
  assert.ok(setSuggestedPar(g,'milk',milk.key))
  assert.equal(restock(g),null)
  assert.equal(g.inventory.milk.qty,8000)
  assert.equal(g.inventory.milk.parDay,4)
  assert.equal(g.today.supplies,3.8)
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  g.inventory.milk.parDay=5
  assert(!validateGame(g))
})

test('targets respect fresh evidence, manual choices, prices, incoming stock and house rules',()=>{
  const g=morning()
  const cups=suggestion(g,'cups')!
  assert.equal(cups.target,150)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(suggestion(g,'cups'),undefined)
  assert.ok(setSuggestedPar(g,'cups',cups.key))
  const milk=suggestion(g,'milk')!
  assert.equal(openDay(g),null)
  assert.equal(buyStock(g,'milk',1),null)
  assert.equal(suggestion(g,'milk')!.increase,0)
  assert.ok(setSuggestedPar(g,'milk',milk.key))
  assert.equal(setPar(g,'milk',6500),null)
  assert.equal(suggestion(g,'milk'),undefined)
  const h=morning()
  for(const p of h.products)if(p.enabled&&p.ingredients.milk)assert.equal(editProduct(h,p.id,{price:99}),null)
  assert.equal(suggestion(h,'milk'),undefined)
  assert.equal(setPar(h,'cups',0),null)
  assert.equal(suggestion(h,'cups'),undefined)
  delete h.history[0].stockFlow
  assert.deepEqual(stockAdvice(h),[])
})

test('unused stock can be switched off without trashing it, including a recipe added after the last shift',()=>{
  const g=morning()
  g.history[0].stockFlow!.expired={berries:500,decaf:250,cream:500,oat:1000}
  assert.equal(suggestion(g,'oat'),undefined)
  assert.equal(suggestion(g,'decaf'),undefined)
  const berry=suggestion(g,'berries')!
  assert.equal(berry.target,0)
  assert.equal(berry.loss,4.5)
  assert.equal(editProduct(g,'smoothie-iced',{enabled:true}),null)
  assert.ok(setSuggestedPar(g,'berries',berry.key))
  assert.equal(suggestion(g,'berries'),undefined)
  assert.equal(g.inventory.berries.par,500)
  const cream=suggestion(g,'cream')!
  assert.equal(setSuggestedPar(g,'cream',cream.key),null)
  assert.equal(g.inventory.cream.par,0)
  assert.equal(g.inventory.cream.qty,500)
  assert.equal(g.today.waste,0)
})

test('for an active ingredient with repeated waste, leave a buffer above the busiest shift',()=>{
  const g=morning()
  g.inventory.cold.par=3000
  for(const l of g.history)l.stockFlow!.used.cold=720
  g.history[0].stockFlow!.expired={cold:500}
  assert.equal(suggestion(g,'cold'),undefined)
  g.history[1].stockFlow!.expired={cold:500}
  assert.equal(suggestion(g,'cold')!.target,1000)
  g.history[0].stockFlow!.used.cold=960
  assert.equal(suggestion(g,'cold')!.target,2000)
  g.history[0].stockFlow!.used.cold=2040
  assert.equal(suggestion(g,'cold'),undefined)
})
