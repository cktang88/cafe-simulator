import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bake,createGame,editProduct,finishOrder,openDay,serveOrder,startOrder,validateGame} from './index'
import {arrive} from './customers'
import {foodChoices} from './foodChoices'
import {prompts} from './dialogue'

function breakfast(seed:number,bagels:boolean,name='Benji'){
  const g=createGame(seed)
  if(bagels){
    assert.equal(editProduct(g,'bagel',{enabled:true}),null)
    assert.equal(bake(g,'bagel'),null)
  }
  assert.equal(openDay(g),null)
  g.orders=[]
  g.approaching=name
  arrive(g)
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  return g
}

test('a shared pastry at the counter fits a companion and preserves the full drink round',()=>{
  assert(!foodChoices('Benji').skipDairy)
  assert(foodChoices('Benji#1').skipDairy)
  for(const seed of [66,69]){
    const g=breakfast(seed,true)
    const plain=breakfast(seed,false)
    const o=g.orders[0]
    const slice=o.items.at(-1)!
    assert.equal(slice.productId,'bagel')
    assert.equal(slice.qty,o.takeaway?3:1)
    assert.equal(o.party,o.takeaway?3:2)
    assert.deepEqual(o.items.slice(0,-1),plain.orders[0].items)
    assert.equal(plain.today.lost,0)
    if(!o.takeaway)assert.match(prompts(g,o).confirm,/to share/)
    assert.equal(startOrder(g,o.id),null)
    assert.equal(finishOrder(g,o.id,.81),null)
    assert.equal(serveOrder(g,o.id),null)
    assert.equal(g.today.byProduct.bagel,slice.qty)
    assert(!g.today.byProduct.cookie&&!g.today.byProduct.croissant)
    if(!o.takeaway)assert.equal(g.guests[0].portions,1)
    assert(validateGame(g))
  }
})

test('a pastry-only group gets one suitable item each or an honest reason for leaving',()=>{
  assert(!foodChoices('Jordan#1').skipDairy)
  assert(foodChoices('Jordan#2').skipDairy)
  for(const seed of [329,370]){
    const served=breakfast(seed,true,'Jordan')
    const o=served.orders[0]
    assert.equal(o.party,3)
    assert.equal(o.items.length,1)
    assert.equal(o.items[0].qty,3)
    assert.equal(o.items[0].productId,'bagel')
    const lost=breakfast(seed,false,'Jordan')
    assert.equal(lost.orders.length,0)
    assert.equal(lost.today.lostByReason['Bakery selection'],1)
    assert.equal(lost.today.lost,1)
    assert.equal(lost.today.stockMisses,undefined)
    assert.equal(lost.today.sales,0)
  }
})
