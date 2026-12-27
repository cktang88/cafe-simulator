import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {arrive,nextArrival,remainingArrivals} from './customers'
import {
  addProduct, campaigns, chooseEvent, createGame, editProduct, forecast, hire, launchCampaign, openDay,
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
    assert.equal(bait.served+bait.lost,plain.served+plain.lost)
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

test('weekday commuter and lunch waves preserve the expected number of visits',()=>{
  function simulate(day:number){
    let total=0,expected=0,morning=0,morningPulse=0,lunch=0,lunchPulse=0
    for(let i=1;i<=20;i++){
      const g=createGame(121+673*i)
      g.day=day
      for(const c of campaigns)assert.equal(launchCampaign(g,c.id),null)
      for(let h=g.openHour;h<g.closeHour;h++)expected+=forecast(g,h)
      while(g.time<g.closeHour*60){
        const next=nextArrival(g)
        assert(next>g.time)
        g.time=next
        if(g.time>=g.closeHour*60)break
        total++
        const pulse=g.time%30<8
        if(g.time<10*60){
          morning++
          if(pulse)morningPulse++
        }else if(g.time>=12*60&&g.time<13*60){
          lunch++
          if(pulse)lunchPulse++
        }
      }
    }
    assert(Math.abs(total-expected)<expected*.07)
    return {morning,morningShare:morningPulse/morning,lunchShare:lunchPulse/lunch}
  }
  const weekday=simulate(2), saturday=simulate(6)
  assert(weekday.morning>saturday.morning*1.25)
  assert(weekday.morningShare>.55&&weekday.lunchShare>.55)
  assert(saturday.morningShare<.4&&saturday.lunchShare<.4)
})

test('a live forecast includes the next party once, then only the rest of the wave',()=>{
  const g=createGame(13)
  assert.equal(launchCampaign(g,'office'),null)
  assert.equal(openDay(g),null)
  g.time=8*60+5
  g.nextArrival=8*60+8
  const before=structuredClone(g)
  assert.equal(remainingArrivals(g,7),0)
  // The first eight minutes used 8 × 2.6 normal minutes of traffic.
  const remaining=1+forecast(g,8)*(60-8*2.6)/60
  assert.ok(Math.abs(remainingArrivals(g,8)-remaining)<1e-8)
  assert.equal(remainingArrivals(g,9),forecast(g,9))
  assert.equal(remainingArrivals(g,g.closeHour),0)
  assert.deepEqual(g,before)

  g.day=7
  assert.ok(Math.abs(remainingArrivals(g,8)-(1+forecast(g,8)*52/60))<1e-8)
  g.nextArrival=9*60
  assert.equal(remainingArrivals(g,8),0)
  assert.ok(Math.abs(remainingArrivals(g,9)-(1+forecast(g,9)))<1e-8)
  g.nextArrival=g.closeHour*60
  assert.equal(remainingArrivals(g,g.closeHour-1),0)
  g.phase='closing'
  g.nextArrival=9*60
  assert.equal(remainingArrivals(g,9),0)
})

test('renaming a recipe twelve times cannot buy footfall or displace another special',()=>{
  const shop=()=>{
    const g=createGame(199)
    for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p.id==='herbal-tea-hot'||p.id==='latte-hot'}),null)
    assert.equal(editProduct(g,'herbal-tea-hot',{special:true}),null)
    return g
  }
  const single=shop(),many=shop()
  for(let i=0;i<12;i++){
    const tea=many.products.find(p=>p.id==='herbal-tea-hot')!
    assert.equal(addProduct(many,{...tea,name:'House tea '+i,color:'#923321'}),null)
    if(i<2)assert.equal(editProduct(many,many.products.at(-1)!.id,{special:true}),null)
  }
  assert.deepEqual(pricingImpact(many),pricingImpact(single))
  for(const hour of [7,11,14])assert.equal(forecast(many,hour),forecast(single,hour))
  for(let i=0;i<250;i++){
    for(const g of [single,many])arrive(g)
    assert.deepEqual(many.orders.map(o=>o.items),single.orders.map(o=>o.items))
    many.orders=[]
    single.orders=[]
  }
})
