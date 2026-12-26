import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {breakEven,createGame,editProduct,hire,RENT} from './index'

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
  assert.equal(breakEven(g),Math.ceil((RENT+8*16)/(latte.price-latte.cost)))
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
