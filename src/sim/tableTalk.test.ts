import assert from 'node:assert/strict'
import {test} from 'node:test'
import {attend,tableOffer,tableContext,type TableReply} from './tableTalk'
import {arrive} from './customers'
import {foodChoices} from './foodChoices'
import {addProduct,atmosphere,bake,editProduct,createGame,openDay,setHouse,startOrder,finishOrder,serveOrder,validateGame,closeDay,nextDay,type Game,type Reply} from './index'
import {guestRecords} from '../guestbook'
import {prompts,respond} from './dialogue'
import {story,threads} from './stories'
import {leaveTables} from './house'
import {cents} from './common'

function coffee(seed=14){
 const g=createGame(seed)
 assert.equal(setHouse(g,{service:'here'}),null)
 openDay(g)
 const o=g.orders[0]
 assert.equal(startOrder(g,o.id),null)
 assert.equal(finishOrder(g,o.id,.72),null)
 assert.equal(serveOrder(g,o.id),null)
 const q=g.guests[0]
 assert(q)
 assert(validateGame(g))
 return {g,q}
}

test('friends lower their voices and callers hang up without changing house rules',()=>{
 for(const activity of ['chat','call'] as const){
   const {g,q}=coffee()
   q.activity=activity
   const before=atmosphere(g)
   assert.equal(attend(g,q.customer,'volume'),null)
   assert(before.noise>atmosphere(g).noise)
   assert.equal(g.house?.sound,'social')
   assert.equal(q.activity,activity==='call'?'phone':'chat')
   assert(validateGame(g))
   assert(!validateGame({...g,guests:[{...q,lowVoices:'yes'}]}))
 }
})

test('attention affects one provisional review once and leaves the original ticket settled',()=>{
 for(const kind of ['chat','water'] as TableReply[]){
   const {g,q}=coffee()
   g.weather='Heat'
   q.activity='call'
   g.today.ratings[0]=g.visits[q.customer].rating=4
   const seed=g.seed
   assert.equal(attend(g,q.customer,kind),null)
   assert.equal(g.today.ratings[0],kind==='chat'?3:5)
   assert.equal(g.visits[q.customer].rating,g.today.ratings[0])
   const copy=JSON.parse(JSON.stringify(g))
   assert(validateGame(copy))
   assert.equal(tableContext(copy,copy.guests[0]).line,q.attention?.line)
   assert.equal(g.seed,seed)
   for(const next of ['water','volume','chat','pastry'] as TableReply[]){
     assert(attend(g,q.customer,next))
     assert.deepEqual(JSON.parse(JSON.stringify(g)),copy)
   }
   assert(!validateGame({...copy,guests:[{...q,attention:null}]}))
   assert(!validateGame({...copy,guests:[{...q,attention:{kind:'leave',line:'Oops'}}]}))
   leaveTables(g,true)
   assert(attend(g,q.customer,'water'))
 }
})

test('guests may decline a pastry and accepting extends the receipt without double counting the visit',()=>{
 let accepted=0,declined=0
 for(let seed=1;seed<=100;seed++){
   const {g,q}=coffee(seed)
   const offer=tableOffer(g,q)
   if(!offer)continue
   const before=structuredClone(g)
   for(const wrong of [undefined,{id:offer.id,price:0},{id:'wrong',price:offer.price}]){
     assert(attend(g,q.customer,'pastry',wrong))
     assert.deepEqual(g,before)
   }
   assert.equal(attend(g,q.customer,'pastry',offer),null)
   assert.equal(g.today.served,1)
   assert.equal(g.today.ratings.length,1)
   assert.equal(g.regulars[q.customer],1)
   assert.equal(g.visits[q.customer].favorite,before.visits[q.customer].favorite)
   assert.equal(g.today.tips,before.today.tips)
   assert(validateGame(g))
   if(!q.pastry){
     declined++
     assert.equal(g.money,before.money)
     assert.deepEqual(g.products,before.products)
     continue
   }
   accepted++
   assert.equal(q.pastry,offer.id)
   assert.equal(q.portions,1)
   assert.equal(q.mealLeft,cents(before.guests[0].mealLeft!-offer.price))
   assert.equal(g.money,cents(before.money+offer.price))
   assert.equal(g.today.costOfGoods,cents(before.today.costOfGoods+offer.cost))
   assert.equal(g.today.sales,cents(before.today.sales+offer.price))
   assert.equal(offer.stock,before.products.find(p=>p.id===offer.id)!.stock-1)
   assert.equal(g.today.byProduct[offer.id],1)
   assert(!tableOffer(g,q))
 }
 assert(accepted>=4&&declined>=10)
})

function counter(name:string,seed:number){
  const g=createGame(seed)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(editProduct(g,'bagel',{enabled:true}),null)
  assert.equal(bake(g,'bagel'),null)
  return orderFor(g,name)
}
function orderFor(g:Game,name:string){
  g.weather='Overcast'
  assert.equal(openDay(g),null)
  g.orders=[]
  g.approaching=name
  arrive(g)
  const o=g.orders[0]
  assert.equal(o.customer,name)
  assert(o.mealLeft!==undefined)
  assert(validateGame(g))
  assert(!validateGame({...g,orders:[{...o,mealLeft:-1}]}))
  return {g,o}
}
function table(name:string,seed:number,reply?:Reply){
  const {g,o}=counter(name,seed)
  const prompt=prompts(g,o).chat
  if(reply)assert.equal(respond(g,o.id,reply),null)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.8),null)
  assert.equal(serveOrder(g,o.id),null)
  const q=g.guests[0]
  assert(q&&!q.pastry)
  assert.equal(q.mealLeft,o.mealLeft)
  assert(validateGame(g))
  return {g,q,prompt}
}

test('seated visitors skip an incompatible special and a shared plate fits every companion',()=>{
  assert(foodChoices('Deb').skipDairy)
  assert(!foodChoices('Linda').skipDairy)
  assert(foodChoices('Linda#1').skipDairy)
  for(const {g,q} of [table('Deb',3),table('Linda',103)]){
    assert.equal(q.party,q.customer==='Deb'?1:2)
    const butter=g.products.find(p=>p.id==='croissant')!
    assert.equal(editProduct(g,butter.id,{special:true}),null)
    assert.equal(tableOffer(g,q)?.id,'bagel')
    assert.equal(editProduct(g,'bagel',{enabled:false}),null)
    assert.equal(tableOffer(g,q),undefined)
    const before=structuredClone(g)
    assert(attend(g,q.customer,'pastry',butter))
    assert.deepEqual(g,before)
    assert(validateGame(g))
  }
})

test('a praline topping and a phone call each rule out a sale',()=>{
  const {g,q}=table('Luca',3)
  assert(foodChoices(q.customer).skipNuts)
  const bagel=g.products.find(p=>p.id==='bagel')!
  assert.equal(addProduct(g,{...bagel,name:'Praline bagel',topping:'nuts'}),null)
  const praline=g.products.at(-1)!
  assert.equal(editProduct(g,praline.id,{special:true}),null)
  praline.stock=4
  praline.bakedDay=g.day
  assert.notEqual(tableOffer(g,q)?.id,praline.id)
  q.activity='call'
  assert.equal(tableOffer(g,q),undefined)
  assert(attend(g,q.customer,'pastry',praline))
  assert.equal(q.attention,undefined)
  assert.equal(q.activity,'call')
  assert(validateGame(g))
})

test('the last few dollars of a meal budget carry through a save and a table offer',()=>{
  const {g,q}=table('Derek',3)
  const croissant=g.products.find(p=>p.id==='croissant')!
  assert(q.mealLeft!<croissant.price)
  assert.equal(editProduct(g,croissant.id,{special:true}),null)
  assert.equal(editProduct(g,'bagel',{price:3}),null)
  assert.equal(tableOffer(g,q)?.id,'bagel')
  for(const id of ['bagel','cookie'])assert.equal(editProduct(g,id,{enabled:false}),null)
  for(const mealLeft of [-1,0.001,23,'3'])assert(!validateGame({...g,guests:[{...q,mealLeft}]}))
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  assert.equal(copy.guests[0].mealLeft,q.mealLeft)
  const balance=copy.money
  assert.equal(attend(copy,q.customer,'pastry',croissant),null)
  assert.match(copy.guests[0].attention!.line,/spend/)
  assert.equal(copy.guests[0].mealLeft,q.mealLeft)
  assert.equal(copy.money,balance)
  assert(validateGame(copy))
  delete q.mealLeft
  assert(validateGame(g))
  assert.equal(tableOffer(g,q)?.id,croissant.id)
})

test('a table story survives a save, a new day and a different errand, then resolves once',()=>{
  const {g:first,q,prompt}=table('Tariq',6,'confirm')
  const context=tableContext(first,q)
  assert.equal(context.chat.question,prompt)
  assert.equal(first.visits.Tariq.persona,'Visitor')
  assert.equal(story(first.visits.Tariq),undefined)
  assert.equal(attend(first,'Tariq','chat'),null)
  const g=JSON.parse(JSON.stringify(first))
  assert(validateGame(g))
  const pending=story(g.visits.Tariq)!
  assert.equal(pending[0],prompt)
  assert.equal(pending[1],context.chat.answer)
  assert.equal(g.visits.Tariq.reply,'confirm')
  assert.equal(g.visits.Tariq.conversations,1)
  assert.equal(g.guests[0].attention?.line,pending[1])
  assert.equal(tableContext(g,g.guests[0]).chat.question,'')
  const notes=guestRecords(g)[0].notes.join(' ')
  assert(notes.includes(pending[1])&&!notes.includes(pending[3]))
  assert(attend(g,'Tariq','chat'))
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  const {o}=orderFor(g,'Tariq')
  o.persona='Neighbor'
  assert(prompts(g,o).chat.endsWith(pending[2]))
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.8),null)
  assert.equal(serveOrder(g,o.id),null)
  const v=g.visits.Tariq
  assert.equal(v.topicAs,'Visitor')
  assert.equal(tableContext(g,g.guests[0]).chat.question,pending[2])
  assert.equal(attend(g,'Tariq','chat'),null)
  assert.equal(g.guests[0].attention?.line,pending[3])
  assert.equal(v.persona,'Neighbor')
  assert.equal(v.reply,'confirm')
  assert.equal(v.conversations,1)
  assert.equal(v.topicAs,undefined)
  assert.equal(story(v),undefined)
  assert(!guestRecords(g)[0].notes.some(line=>line.startsWith('Last chat')))
  assert(validateGame(g))
})

test('a counter conversation, quick service, or the guest declining a chat is respected at the table',()=>{
  for(const reply of ['chat','quick'] as const){
    for(const name of ['Tariq','Grace']){
      const {g,q}=table(name,6,reply)
      const visit=structuredClone(g.visits[name])
      assert.equal(!!story(visit),reply==='chat'&&name==='Tariq')
      const {chat}=tableContext(g,q)
      assert.equal(chat.topic,undefined)
      assert.equal(attend(g,name,'chat'),null)
      assert.deepEqual(g.visits[name],visit)
      assert(!tableOffer(g,q))
      assert(validateGame(g))
    }
  }
})

test('talking to a pair of visitors offers a story without silencing the group',()=>{
  const {g,q}=table('Owen',103)
  const {chat,line,activity}=tableContext(g,q)
  assert.equal(activity,'chat')
  assert.equal(q.party,2)
  assert.doesNotMatch(line,/you two/)
  assert.equal(g.visits.Owen.persona,'Visitor')
  assert.equal(attend(g,q.customer,'chat'),null)
  assert.equal(g.visits.Owen.topicAs,'Visitor')
  assert.equal(chat.answer,story(g.visits.Owen)?.[1])
  assert.doesNotMatch(chat.answer,/live around/)
  assert.equal(q.activity,'chat')
  assert(!q.lowVoices)
  assert(attend(g,q.customer,'volume'))
  assert(validateGame(g))
})

test('a hard stop, a poor cup and noise take priority over stories and sales',()=>{
  for(const situation of ['shortened','early','cup'] as const){
    const {g,q}=table('Tariq',6)
    const v=g.visits.Tariq
    g.today.ratings[q.ratingIndex!]=v.rating=3
    if(situation==='shortened'){
      q.activity='laptop'
      q.shortened=true
    }else if(situation==='early')g.today.lastCall=g.time
    else v.concern='weak'
    const {line,chat}=tableContext(g,q)
    assert.match(line,/loud|early|watered down/)
    assert.equal(chat.topic,undefined)
    assert.equal(tableOffer(g,q),undefined)
    g.weather='Heat'
    assert.equal(attend(g,q.customer,'water'),null)
    assert.equal(v.rating,3)
    assert.equal(v.topic,undefined)
  }
})

test('a particular guest notices light ice and gets to finish a call before an offer',()=>{
  const {g,q}=table('Luca',3,'confirm')
  q.activity='break'
  assert.equal(g.visits.Luca.modifier,'Light ice')
  assert.match(tableContext(g,q).chat.question,/ice/)
  assert.match(tableContext(g,q).chat.answer,/light/)
  q.activity='call'
  assert.equal(tableContext(g,q).activity,'call')
  assert.equal(tableOffer(g,q),undefined)
  g.time+=11
  assert.equal(tableContext(g,q).activity,'phone')
  assert.match(tableContext(g,q).line,/texting/)
  assert(tableOffer(g,q))
  assert.equal(attend(g,q.customer,'chat'),null)
  assert.equal(story(g.visits.Luca),undefined)
  assert(validateGame(g))
})

test('every pending topic can be answered at a table and waiting for a quieter moment keeps it open',()=>{
  const {g:base}=table('Tariq',6)
  base.regulars.Tariq=2
  for(const [role,series] of Object.entries(threads)){
    for(const [topic,exchange] of series.entries()){
      const g=structuredClone(base)
      const q=g.guests[0]
      const v=g.visits.Tariq
      Object.assign(v,{topicAs:role,topic,conversations:1})
      assert(validateGame(g))
      const {chat}=tableContext(g,q)
      assert.equal(chat.question,exchange[2])
      assert.equal(chat.answer,exchange[3])
      const paused=structuredClone(g)
      assert.equal(attend(paused,q.customer,'water'),null)
      assert.equal(story(paused.visits.Tariq),exchange)
      assert.equal(attend(g,q.customer,'chat'),null)
      assert.equal(q.attention?.line,exchange[3])
      assert.equal(v.conversations,1)
      assert.equal(story(v),undefined)
      assert(validateGame(g))
    }
  }
})

test('a laptop without a socket, a louder room and departure each change the same conversation',()=>{
  const {g,q}=table('Luca',3)
  q.activity='laptop'
  q.until=g.time+59
  delete q.chairs
  const start=tableContext(g,q)
  assert.match(start.line,/charg|battery/)
  assert.match(start.chat.question,/battery/)
  g.time+=23
  assert.match(tableContext(g,q).chat.answer,/save/)
  const crowd=Array.from({length:3},()=>({...q,party:3,activity:'chat' as const}))
  g.guests.push(...crowd)
  assert.match(tableContext(g,q).chat.question,/loud/)
  assert.equal(tableContext(g,q).chat.topic,undefined)
  g.guests.splice(1)
  g.time=q.until-4
  assert.match(tableContext(g,q).line,/going/)
  assert.equal(tableOffer(g,q),undefined)
  assert.equal(attend(g,q.customer,'chat'),null)
  assert.equal(story(g.visits.Luca),undefined)
})
