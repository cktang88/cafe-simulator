import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {arrive,bookPickup} from './customers'
import {atRegister} from './checkout'
import {prompts} from './dialogue'
import {ledger} from './common'
import {chooseEvent,closeDay,nextDay,MINUTES_PER_SECOND,tick,createGame,finishOrder,openDay,serveOrder,startOrder,validateGame} from './index'

test('guest book keeps the latest order while accepting older product-only saves',()=>{
  const g=createGame(813)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(serveOrder(g,o.id),null)
  const record=g.visits[o.customer]
  assert.equal(record.itemName,o.items[0].name)
  assert.equal(record.modifier,o.modifier)
  assert.equal(record.persona,o.persona)
  assert.equal(record.takeaway,o.takeaway)
  assert(validateGame(g))
  for(const invalid of [{temp:'iced'},{oat:1},{party:7},{modifier:'Decaf'},{persona:'invented'}]){
    const copy=structuredClone(g)
    Object.assign(copy.visits[o.customer],invalid)
    assert(!validateGame(copy))
  }
  const {day,favorite,rating}=record
  g.visits[o.customer]={day,favorite,rating}
  assert(validateGame(g))
})

function regular(modifier:string){
  const g=createGame(1)
  g.history=[g.today]
  g.day=2
  g.today=ledger(g.day)
  g.phase='open'
  g.nextArrival=g.time+4
  g.nextIncident=g.time+60
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  g.regulars.Ivy=1
  g.visits.Ivy={
    favorite:'latte-hot',day:1,rating:5,base:'latte',temp:'hot',itemName:'Latte',
    party:2,takeaway:true,persona:'Commuter',modifier,decaf:modifier==='Decaf',oat:modifier==='Oat milk',
  }
  return g
}

test('a regular orders their actual double round, including substitutions and their surcharge',()=>{
  for(const modifier of ['Oat milk','Decaf','Extra shot','Extra hot','']){
    const g=regular(modifier)
    if(modifier==='Oat milk')g.inventory.milk={qty:0,lots:[],par:0}
    if(modifier==='Decaf')g.inventory.beans={qty:0,lots:[],par:0}
    arrive(g)
    const o=g.orders[0]
    assert.equal(o.customer,'Ivy')
    assert.equal(o.regular,true)
    assert.equal(o.quote,'The usual, please!')
    assert.equal(o.modifier,modifier)
    assert.equal(o.persona,'Commuter')
    assert.equal(o.party,2)
    assert.equal(o.takeaway,true)
    assert.equal(o.ingredients.cups,2)
    assert.equal(o.total,9.5+(modifier==='Oat milk'?1.5:modifier==='Extra shot'?2:0))
    if(modifier==='Oat milk')assert.equal(o.ingredients.oat,420)
    if(modifier==='Decaf')assert.equal(o.ingredients.decaf,36)
    if(modifier==='Extra shot')assert.equal(o.ingredients.beans,54)
    assert(validateGame(g))
  }
})

test('the regular notices a disabled or overpriced favorite and requests a compatible alternative',()=>{
  for(const scenario of ['price','menu','oat','decaf']){
    const g=regular(scenario==='oat'?'Oat milk':'Decaf')
    const main=g.products.find(p=>p.id==='latte-hot')!
    if(scenario==='price')main.price=99.99
    if(scenario==='menu')main.enabled=false
    if(scenario==='oat'||scenario==='decaf')g.inventory[scenario]={qty:0,lots:[],par:0}
    g.products.find(p=>p.id==='lemonade-iced')!.enabled=true
    arrive(g)
    const o=g.orders[0]
    assert(o.regular)
    assert.equal(o.items[0].productId,'lemonade-iced')
    assert(!o.ingredients.beans&&!o.ingredients.milk)
    assert.match(o.quote,scenario==='menu'?/off the menu/:scenario==='price'?/over budget/:new RegExp(scenario))
    assert.equal(startOrder(g,o.id),null)
    assert.equal(finishOrder(g,o.id,1),null)
    assert.equal(serveOrder(g,o.id),null)
    assert(g.visits.Ivy[scenario==='oat'?'oat':'decaf'])
    assert(validateGame(g))
  }
})

test('an extended guest book still recognizes every repeat and never re-rolls a usual order',()=>{
  const g=createGame(121)
  let usual=0,repeats=0,roles=0,parties=0,service=0,requests=0
  const visits=new Map<string,{portrait:number;id:string;modifier:string;party:number;takeaway:boolean;persona:string}>()
  for(let i=0;i<8;i++){
    assert.equal(openDay(g),null)
    while(g.phase!=='report'){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
      for(const o of [...g.orders]){
        if(g.event||!g.orders.includes(o))break
        if(o.status==='making'||o.status==='packed'||o.status==='waiting'&&o.pickupAt!==undefined)continue
        if(o.status==='waiting'){
          if(atRegister(o)&&g.orders.filter(q=>q.status==='making').length<3)assert.equal(startOrder(g,o.id),null)
          continue
        }
        const prior=visits.get(o.customer)
        assert.equal(o.regular,!!prior)
        if(prior){
          repeats++
          assert.equal(o.portrait,prior.portrait)
          if(prior.persona!==o.persona)roles++
          if(prior.id===o.items[0].productId){
            if(prior.party!==o.party)parties++
            if(prior.takeaway!==o.takeaway)service++
            if(prior.modifier!==o.modifier){
              assert.ok(prior.modifier!=='Oat milk'&&prior.modifier!=='Decaf')
              requests++
            }
          }
        }
        const current={portrait:o.portrait,id:o.items[0].productId,modifier:o.modifier,party:o.party,takeaway:o.takeaway,persona:o.persona}
        if(o.quote==='The usual, please!'){
          usual++
          assert.deepEqual(current,prior)
        }
        visits.set(o.customer,current)
        assert.equal(serveOrder(g,o.id),null)
      }
      tick(g,.5)
    }
    assert(validateGame(JSON.parse(JSON.stringify(g))))
    assert.equal(nextDay(g),null)
  }
  assert(visits.size>192)
  assert(repeats>50&&usual>30)
  assert(roles>5&&parties>3&&service>3&&requests>1)
})

test('buying a pastry does not erase a returning guest’s beverage preferences',()=>{
  for(const modifier of ['Oat milk','Decaf']){
    const g=regular(modifier)
    const pastry=g.products.find(p=>p.id==='cookie')!
    pastry.enabled=true
    const latte=g.products.find(p=>p.id==='latte-hot')!
    latte.enabled=false
    arrive(g)
    const pickup=g.orders[0]
    assert.equal(pickup.customer,'Ivy')
    assert.equal(startOrder(g,pickup.id),null)
    assert.equal(finishOrder(g,pickup.id,1),null)
    assert.equal(serveOrder(g,pickup.id),null)
    assert.equal(g.visits.Ivy.favorite,'cookie')
    assert.equal(g.visits.Ivy.modifier,'')
    assert(validateGame(g))
    assert.equal(closeDay(g),null)
    assert.equal(nextDay(g),null)
    pastry.enabled=false
    latte.enabled=true
    g.seed=1
    arrive(g)
    const drink=g.orders[0]
    assert.equal(drink.customer,'Ivy')
    assert.equal(drink.items[0].productId,'latte-hot')
    assert.equal(drink.modifier,modifier)
  }
})

test('a regular who cannot substitute their drink explains the lost purchase',()=>{
  const g=regular('Decaf')
  g.inventory.decaf={qty:0,lots:[],par:0}
  g.products.find(p=>p.id==='mug')!.enabled=true
  arrive(g)
  assert.equal(g.orders.length,0)
  assert.equal(g.today.lostByReason['Sold out'],1)
  assert.match(g.log[0].text,/Ivy.*No decaf/)
  assert(validateGame(g))
})

test('group contacts collect quoted items without changing personal usuals',()=>{
  for(const modifier of ['Oat milk','Decaf']){
    const g=regular(modifier)
    const personal=structuredClone(g.visits.Ivy)
    for(const id of ['cookie','mug','matcha-iced'])g.products.find(p=>p.id===id)!.enabled=true
    g.nextArrival=g.time+30
    for(const kind of ['matcha','bakery','merch'] as const)assert(bookPickup(g,kind))
    assert.equal(new Set(g.orders.map(o=>o.portrait)).size,3)
    assert(validateGame(JSON.parse(JSON.stringify(g))))
    for(const [i,o] of [...g.orders].entries()){
      assert.notEqual(o.customer,'Ivy')
      assert.match(o.quote,[/yoga/,/meeting/,/hotel/][i])
      assert.equal(o.party,3)
      assert.equal(o.modifier,'')
      assert.equal(startOrder(g,o.id),null)
      if(o.checkoutAt)tick(g,(o.checkoutAt-g.time)/MINUTES_PER_SECOND)
      assert.equal(finishOrder(g,o.id,1),null)
      assert.equal(serveOrder(g,o.id),null)
      assert.equal(g.visits[o.customer].favorite,o.items[0].productId)
    }
    assert.deepEqual(g.visits.Ivy,personal)
    assert.equal(g.regulars.Ivy,1)
    assert(validateGame(g))
    assert.equal(closeDay(g),null)
    assert.equal(nextDay(g),null)
    g.seed=1
    arrive(g)
    const latte=g.orders[0]
    assert.equal(latte.customer,'Ivy')
    assert.equal(latte.persona,'Commuter')
    assert.equal(latte.quote,'The usual, please!')
    assert.equal(latte.party,2)
    assert.equal(latte.items[0].productId,'latte-hot')
    assert.equal(latte.modifier,modifier)
    assert.equal(latte.ingredients.cups,2)
    assert(!latte.ingredients.matcha)
    assert.deepEqual(modifier==='Decaf'?latte.ingredients.decaf:latte.ingredients.oat,modifier==='Decaf'?36:420)
  }
})

test('loading an old in-progress group ticket keeps the assigned guest’s personal profile',()=>{
  const g=regular('Decaf')
  const prior=structuredClone(g.visits.Ivy)
  g.products.find(p=>p.id==='matcha-iced')!.enabled=true
  assert(bookPickup(g,'matcha'))
  const ticket=g.orders[0]
  Object.assign(ticket,{customer:'Ivy',portrait:0,persona:'Office run',regular:true,
    quote:'I called ahead for the group order.'})
  assert.equal(startOrder(g,ticket.id),null)
  const restored=JSON.parse(JSON.stringify(g))
  assert(validateGame(restored))
  assert.equal(finishOrder(restored,ticket.id,1),null)
  assert.equal(serveOrder(restored,ticket.id),null)
  assert.equal(restored.regulars.Ivy,2)
  assert.deepEqual(restored.visits.Ivy,{...prior,day:2,rating:restored.today.ratings[0]})
  assert(validateGame(restored))
})

test('a sold-out usual survives a fallback receipt, a reload and the next opening',()=>{
  const g=regular('Decaf')
  const latte=g.products.find(p=>p.id==='latte-hot')!
  const alternative=g.products.find(p=>p.id==='lemonade-iced')!
  latte.enabled=false
  alternative.enabled=true
  for(let day=2;day<=3;day++){
    g.phase='open'
    g.nextArrival=g.time+45
    g.nextIncident=g.time+60
    g.approaching='Ivy'
    arrive(g)
    const o=g.orders[0]
    assert.equal(o.customer,'Ivy')
    assert.equal(o.substitute,true)
    assert.equal(o.items[0].productId,alternative.id)
    assert(validateGame(g))
    assert.equal(startOrder(g,o.id),null)
    assert.equal(finishOrder(g,o.id,1),null)
    assert.equal(serveOrder(g,o.id),null)
    assert.equal(g.visits.Ivy.favorite,alternative.id)
    assert.equal(g.visits.Ivy.habit?.favorite,'latte-hot')
    assert.equal(g.visits.Ivy.habit?.modifier,'Decaf')
    assert.equal(g.visits.Ivy.habit?.day,1)
    assert(validateGame(g))
    assert.equal(closeDay(g),null)
    assert.equal(nextDay(g),null)
  }
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  for(const bad of [{habit:{}},{day:99},{party:0},{favorite:'milk'},{temp:'iced'},{oat:'yes'}]){
    const forged:typeof g=structuredClone(copy)
    Object.assign(forged.visits.Ivy.habit!,bad)
    assert(!validateGame(forged))
  }
  for(const p of copy.products)p.enabled=p.id===latte.id
  copy.seed=1
  copy.approaching='Ivy'
  arrive(copy)
  assert.equal(copy.orders[0].items[0].productId,latte.id)
  assert.equal(copy.orders[0].modifier,'Decaf')
  assert.equal(copy.orders[0].substitute,undefined)
  assert.doesNotMatch(copy.orders[0].quote,/usual, please|same again/i)
})

test('a change of temperature or weekend errand preserves oat milk and the conversation thread',()=>{
  for(const [topic,topicAs] of [[undefined,undefined],[1,undefined],[1,'Commuter']] as const){
    const g=regular('Oat milk')
    g.weather='Heat'
    g.products.find(p=>p.id==='latte-iced')!.enabled=true
    const first=g.visits.Ivy
    delete g.visits.Ivy
    delete g.regulars.Ivy
    g.visits.Mina={...first,party:1,topic,topicAs}
    g.regulars.Mina=1
    g.approaching='Mina'
    arrive(g)
    const order=g.orders[0]
    assert.equal(order.persona,'Commuter')
    assert.equal(order.modifier,'Oat milk')
    assert.equal(order.items[0].productId,'latte-iced')
    assert.match(order.quote,/iced/)
    assert.equal(order.ingredients.milk,undefined)
    assert(validateGame(g))
    assert.equal(startOrder(g,order.id),null)
    assert.equal(finishOrder(g,order.id,1),null)
    assert.equal(serveOrder(g,order.id),null)
    assert.equal(g.visits.Mina.habit?.favorite,'latte-hot')
    assert(validateGame(g))
    const weekend=regular('Oat milk')
    weekend.day=7
    weekend.history=Array.from({length:6},(_,i)=>ledger(i+1))
    weekend.today=ledger(7)
    for(const bin of Object.values(weekend.inventory))for(const lot of bin.lots)if(lot.expires)lot.expires+=6
    weekend.weather='Heat'
    weekend.regulars={...g.regulars}
    weekend.visits=structuredClone(g.visits)
    weekend.approaching='Mina'
    arrive(weekend)
    const second=weekend.orders[0]
    assert.equal(second.persona,topic===undefined||topicAs?'Foodie':'Commuter')
    if(topicAs){
      assert.match(prompts(weekend,second).chat,/new job/)
      assert.equal(weekend.visits.Mina.topicAs,'Commuter')
    }
    assert.equal(second.modifier,'Oat milk')
    assert.equal(second.items[0].productId,'latte-hot')
    assert.doesNotMatch(second.quote,/usual, please/i)
    assert(validateGame(weekend))
  }
})
