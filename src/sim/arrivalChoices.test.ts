import test from 'node:test'
import assert from 'node:assert/strict'
import {arrive,lastSeating} from './customers'
import {foodChoices,requiredChoice} from './foodChoices'
import {consume} from './inventory'
import {chooseRound} from './round'
import {
  createGame,designProduct,editProduct,finishOrder,openDay,serveOrder,setHouse,startOrder,takeOrders,tick,validateGame,
} from './index'

test('a guest after final seating can collect a drink but cannot book a table',()=>{
  for(const service of ['here','both','takeaway'] as const){
    const g=createGame(421)
    setHouse(g,{service})
    openDay(g)
    g.orders=[]
    g.time=lastSeating(g)
    assert.equal(g.time,g.closeHour*60-15)
    g.nextArrival=g.nextIncident=g.time+8
    let takeaway=0
    for(let i=0;i<100;i++){
      arrive(g)
      const order=g.orders[0]
      if(!order)continue
      assert.ok(order.takeaway)
      assert.equal(order.chairs,undefined)
      if(order.ingredients.cups){
        takeaway++
        assert.equal(order.ingredients.cups,order.party)
      }
      assert.ok(validateGame(g))
      g.orders=[]
    }
    if(service==='here'){
      assert.equal(takeaway,0)
      assert.ok(g.today.lostByReason['No seating']>10)
    }else assert.ok(takeaway>10)
  }
})

test('a group either gets a whole round or goes elsewhere when stock runs low',()=>{
  const g=createGame(53)
  // Walt comes in for tea in this neighborhood. Give his family
  // enough for two cups in one shop, but just one cup in its twin.
  for(const p of g.products)editProduct(g,p.id,{enabled:p.id==='black-tea-hot'})
  openDay(g)
  const first=g.orders[0]
  assert.equal(startOrder(g,first.id),null)
  assert.equal(finishOrder(g,first.id,1),null)
  assert.equal(serveOrder(g,first.id),null)
  const short=structuredClone(g)
  consume(short,{tea:short.inventory.tea.qty-4})
  tick(g,20.01)
  tick(short,20.01)
  assert.equal(g.orders[0].customer,'Walt')
  assert.equal(g.orders[0].party,2)
  assert.equal(g.orders[0].chairs?.length,2)
  assert.equal(short.orders.length,0)
  assert.equal(short.today.lostByReason['Sold out'],1)
  assert.match(short.log[0].text,/Walt .*everyone/)
  assert.equal(short.inventory.tea.qty,4)
  assert.ok(validateGame(short))
})

test('decaf and oat substitutions check tea, sweet foam and the custom base',()=>{
  const g=createGame()
  const latte=g.products.find(p=>p.id==='latte-hot')!
  const neither=foodChoices('Ivy')
  const oat={...neither,oat:true}
  const decaf={...neither,decaf:true}
  const both={...oat,decaf:true}
  const special=designProduct({...latte,milk:'oat',decaf:true,flavor:'matcha',topping:'cream'})
  assert.equal(requiredChoice(special,neither),'')
  assert.equal(requiredChoice(special,oat),null)
  assert.equal(requiredChoice(special,decaf),null)
  assert.equal(requiredChoice(latte,both),null)
  assert.equal(requiredChoice(designProduct({...latte,milk:'oat'}),both),'Decaf')
  assert.equal(requiredChoice(designProduct({...latte,decaf:true}),both),'Oat milk')
  assert.equal(requiredChoice(designProduct({...latte,decaf:true,milk:'oat'}),both),'')
  assert.equal(requiredChoice(designProduct({...latte,topping:'foam'}),oat),null)
  assert.equal(requiredChoice(g.products.find(p=>p.id==='herbal-tea-hot')!,decaf),'')
  for(const id of ['matcha-iced','cold-brew-iced','green-tea-iced','chai-hot'])
    assert.equal(requiredChoice(g.products.find(p=>p.id===id)!,decaf),null)
  assert.equal(requiredChoice(designProduct({...latte,topping:'nuts'}),{...neither,skipNuts:true}),null)
  assert.equal(requiredChoice(g.products.find(p=>p.id==='croissant')!,{...neither,skipDairy:true}),null)
})

test('a retired oat-decaf drink for a companion never gets swapped to dairy or caffeine',()=>{
  const g=createGame(9)
  const latte=g.products.find(p=>p.id==='latte-hot')!
  const lemonade=g.products.find(p=>p.id==='lemonade-iced')!
  const mixed=designProduct({...latte,decaf:true,milk:'oat',flavor:'matcha',topping:'cream'})
  const guest={day:1,rating:5,favorite:latte.id,party:2,round:[
    {favorite:'custom-7',itemName:'My little cup',base:'latte',temp:'hot' as const,modifier:'',oat:true,decaf:true},
  ]}
  const choose=(options:typeof g.products)=>chooseRound(g,'Ivy','Freelancer',{product:latte,modifier:''},2,options,()=>1,guest)
  assert.deepEqual(choose([latte,mixed]),[])
  const lines=choose([latte,mixed,lemonade])
  assert.equal(lines.length,2)
  assert.equal(lines[1].product,lemonade)
  assert.equal(lines[1].qty,1)
})

test('a personal request late in a round changes the lead cup once, leaving the batch beside it',()=>{
  const g=createGame(77)
  for(const p of g.products)editProduct(g,p.id,{enabled:p.id==='espresso-hot'})
  openDay(g)
  g.orders=[]
  const seen=new Set<string>()
  for(let k=0;k<450&&seen.size<2;k++){
    arrive(g)
    const o=g.orders[0]
    if(o?.modifier&&o.party>1&&o.items.slice(1).every(line=>line.modifier===undefined)){
      assert.equal(o.items.length,2)
      assert.equal(o.items[0].qty,1)
      assert.equal(o.items[1].qty,o.party-1)
      const decaf=o.modifier==='Decaf'
      const extra=o.modifier==='Extra shot'
      assert.ok(decaf||extra)
      assert.equal(o.ingredients.decaf,decaf?18:undefined)
      assert.equal(o.ingredients.beans,18*(o.party-(decaf?1:0))+(extra?9:0))
      assert.equal(o.total,o.party*3+(extra?1:0))
      assert.ok(validateGame(g))
      seen.add(o.modifier)
    }
    g.orders=[]
  }
  assert.deepEqual([...seen].sort(),['Decaf','Extra shot'])
})

test('the same commuter joins a moving register but balks behind four unpaid customers',()=>{
  const g=createGame(158)
  setHouse(g,{service:'takeaway'})
  openDay(g)
  for(const p of g.products)editProduct(g,p.id,{enabled:p.id==='espresso-hot'})
  g.orders=[]
  delete g.approaching
  for(let n=0;n<30&&g.orders.length<4;n++)arrive(g)
  assert.equal(g.orders.length,4)
  const paid=structuredClone(g)
  const staffed=structuredClone(g)
  staffed.staff[0].hired=staffed.staff[1].hired=true
  assert.equal(takeOrders(paid,paid.orders[0].id),null)
  assert.equal(paid.orders.filter(o=>o.paid!==undefined&&o.status==='waiting').length,1)
  g.seed=paid.seed=staffed.seed=1
  arrive(g)
  arrive(paid)
  arrive(staffed)
  assert.equal(g.orders.length,4)
  assert.equal(paid.orders.length,5)
  const last=paid.orders[4]
  assert.equal(last.persona,'Commuter')
  assert.ok(g.log[0].text.includes(last.customer+' saw the line'))
  assert.equal(staffed.orders[4].customer,last.customer)
  assert.ok(validateGame(g)&&validateGame(paid)&&validateGame(staffed))
})
