import assert from 'node:assert/strict'
import {test} from 'node:test'
import {atRegister} from './checkout'
import {buyStock,inbound,packSpace,eta} from './deliveries'
import {atBreak,keepPlaying,projection,simulate,startShift} from './featured'
import {campaigns,createGame,ingredients,launchCampaign,margin,MINUTES_PER_SECOND,serveOrder,takeOrders,tick,validateGame} from './index'
import {orderSupplies,supplyList,supplyQuote,withSupplies} from './supplyRun'

function advertisedMorning(seed=3){
  const g=createGame(seed)
  for(const c of campaigns)assert.equal(launchCampaign(g,c.id),null)
  assert.equal(startShift(g),null)
  while(!atBreak(g)){
    const next=g.orders.find(o=>atRegister(o)&&g.time>=o.arrivedAt+.25)
    if(next)assert.equal(takeOrders(g,next.id),null)
    for(const o of [...g.orders])if(o.status==='ready')assert.equal(serveOrder(g,o.id),null)
    tick(g,.5/MINUTES_PER_SECOND)
  }
  return g
}

test('several cartons on one truck match the quoted shift after saving and closing',()=>{
  for(const seed of [1,3,7,24]){
    const g=advertisedMorning(seed)
    const from=projection(g)
    const cart=supplyList(g,from)
    assert(Object.keys(cart).length>=2)
    const receipt=supplyQuote(g,cart)
    assert.equal(receipt.blocked,null)
    assert.equal(receipt.due,510)
    const stored=structuredClone(g)
    const alt=withSupplies(g,cart,receipt.key)!
    assert(alt.served>from.served)
    assert.equal(alt.error,null)
    assert.deepEqual(g,stored)
    assert.deepEqual(projection(g),from)
    assert.equal(orderSupplies(g,cart,receipt.key),null)
    assert.equal(g.money,+((stored.money-receipt.cost).toFixed(2)))
    for(const [id,count] of Object.entries(cart)){
      assert.equal(inbound(g,id),count)
      assert.deepEqual(g.inventory[id],stored.inventory[id])
    }
    const paid=JSON.parse(JSON.stringify(g))
    assert(validateGame(paid))
    assert.deepEqual(projection(paid),alt)
    assert.equal(simulate(paid),null)
    assert.equal(paid.money,alt.cash)
    assert.equal(paid.today.served,alt.served)
    assert.equal(paid.today.sales,alt.sales)
    assert.equal(margin(paid.today),alt.profit)
    assert(validateGame(paid))
  }
})

test('one low balance, full shelf or revised quote cannot pay for a partial order',()=>{
  const g=advertisedMorning()
  const cart={cold:1,milk:1,beans:0}
  const receipt=supplyQuote(g,cart)
  assert.equal(receipt.packs,2)
  assert.equal(receipt.cost,12.2)
  const cases:Record<string,number>[]=[{...cart,milk:-1},{...cart,milk:55},{cold:.25},{unknown:1},{},{cold:0}]
  for(const invalid of cases){
    const q=supplyQuote(g,invalid)
    const before=structuredClone(g)
    assert(q.blocked)
    assert(orderSupplies(g,invalid,q.key))
    assert.deepEqual(g,before)
  }
  const empty=structuredClone(g)
  empty.money=11
  const before=structuredClone(empty)
  assert(orderSupplies(empty,cart,receipt.key))
  assert.deepEqual(empty,before)
  assert(orderSupplies(g,{...cart,milk:2},receipt.key))
  assert.equal(inbound(g,'cold'),0)
  const item=ingredients.find(i=>i.id==='milk')!
  assert.equal(buyStock(g,item.id,packSpace(g,item)),null)
  const full=structuredClone(g)
  assert(orderSupplies(g,cart,receipt.key))
  assert.deepEqual(g,full)
})

test('orders merge on the same truck, exclusions cost nothing and par stays put',()=>{
  const g=advertisedMorning()
  assert.equal(buyStock(g,'milk',1),null)
  const par=g.inventory.milk.par
  const cart={cold:0,milk:2,lemon:1}
  const q=supplyQuote(g,cart)
  assert.equal(orderSupplies(g,cart,q.key),null)
  assert.equal(inbound(g,'cold'),0)
  assert.equal(inbound(g,'milk'),3)
  assert.equal(g.deliveries?.length,2)
  assert(g.deliveries?.every(d=>d.due===eta(g)))
  assert.equal(g.inventory.milk.par,par)
  assert.equal(keepPlaying(g),null)
  assert(orderSupplies(g,cart,q.key))
  assert.equal(withSupplies(g,cart,q.key),undefined)
  assert(validateGame(g))
})
