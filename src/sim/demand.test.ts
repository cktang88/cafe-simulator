import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {arrive} from './customers'
import {
  campaigns, chooseEvent, createGame, editProduct, forecast, hire, launchCampaign, openDay,
  orderMerch, pricingImpact, tick, validateGame, type Game,
} from './index'

function shirtShop(seed:number,bait:boolean){
  const g=createGame(seed)
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p.id==='shirt',special:false}),null)
  assert.equal(orderMerch(g,'shirt',65),null)
  assert.equal(editProduct(g,'shirt',{special:true}),null)
  if(bait){
    assert.equal(editProduct(g,'cookie',{price:99.99,special:true}),null)
    for(const id of ['brownie','tote','cake','cup','scone'])assert.equal(editProduct(g,id,{enabled:true}),null)
  }
  assert.equal(hire(g,'jo'),null)
  for(const c of campaigns)assert.equal(launchCampaign(g,c.id),null)
  return g
}

function run(g:Game){
  assert.equal(openDay(g),null)
  // Compare identical traffic without a bakery-only incident changing the seed.
  g.nextIncident=g.closeHour*60+1
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert(validateGame(g))
  return g.today
}

test('unaffordable pastries and empty listings cannot create retail demand',()=>{
  let total=0
  for(let i=0;i<8;i++){
    const seed=121+673*i
    const a=shirtShop(seed,false),b=shirtShop(seed,true)
    assert.deepEqual(pricingImpact(a),pricingImpact(b))
    assert.equal(forecast(a,8),forecast(b,8))
    const plain=run(a),bait=run(b)
    assert.equal(bait.byProduct.shirt,plain.byProduct.shirt)
    assert.equal(bait.sales,plain.sales)
    total+=plain.byProduct.shirt??0
  }
  assert(total>8&&total<100)
})

test('takeaway-only visitors leave when there are no cups, others accept seating',()=>{
  const g=createGame(803)
  for(const p of g.products)p.enabled=p.id==='latte-hot'
  g.inventory.cups={qty:0,par:0,lots:[]}
  let seated=0
  for(let i=0;i<160;i++){
    arrive(g)
    const o=g.orders.shift()
    if(o){assert.equal(o.takeaway,false);seated++}
  }
  const refused=g.today.lostByReason['No cups']??0
  assert(refused>30&&seated>30)
})
