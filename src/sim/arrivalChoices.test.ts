import test from 'node:test'
import assert from 'node:assert/strict'
import {arrive,lastSeating} from './customers'
import {foodChoices,requiredChoice} from './foodChoices'
import {consume} from './inventory'
import {chooseRound} from './round'
import {
  createGame,designProduct,editProduct,finishOrder,openDay,serveOrder,setHouse,startOrder,tick,validateGame,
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
